import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need } from '@/lib/hl';
import { draftPack, withDraftLock, ensureApprovalColumn } from '@/lib/hl-pack';
import { AiWait } from '@/lib/ai';

export const maxDuration = 300;

// GET ?questionId= -> latest pack (examiner or owner). POST {questionId} -> draft a new pack.
// PUT {packId, decision, removeItems} -> approve / reject (reject also un-approves): OWNER ONLY, never a guest. The only automatic approval is in hl-pack.ts (all checks passed, setting on).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'owner'); if ('deny' in a) return a.deny;
  const qid = Number(new URL(req.url).searchParams.get('questionId')); await ensureApprovalColumn();
  const [p] = await q(`SELECT id, pack_version, status, approved_by, pack, sources FROM reference_packs WHERE question_id=$1 ORDER BY (status='approved') DESC, pack_version DESC LIMIT 1`, [qid]);
  return NextResponse.json({ pack: p ?? null });
}
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'owner'); if ('deny' in a) return a.deny;
  const { questionId } = await req.json();
  try {
    const r = await withDraftLock(Number(questionId), () => draftPack(Number(questionId)));
    if (r === 'busy') return NextResponse.json({ already: true }); // someone else is drafting this question right now: do not start a second draft
    return NextResponse.json({ packId: r.id, version: r.version, insufficient: r.pack.insufficient, autoApproved: r.autoApproved });
  }
  catch (e: any) {
    if (e instanceof AiWait) return NextResponse.json({ wait: true, retryAt: e.retryAt, message: e.message }); // Google is busy: not a failure, the page waits until retryAt and asks again
    return NextResponse.json({ error: String(e.message) }, { status: 502 });
  }
}
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'owner'); if ('deny' in a) return a.deny;
  const { packId, decision, removeItems = [] } = await req.json(); await ensureApprovalColumn();
  const [p] = await q<any>(`SELECT * FROM reference_packs WHERE id=$1`, [packId]);
  if (!p) return NextResponse.json({ error: 'No such pack' }, { status: 404 });
  if (decision === 'reject') { await q(`UPDATE reference_packs SET status='rejected' WHERE id=$1`, [packId]); return NextResponse.json({ ok: true }); }
  const pack = p.pack;
  for (const key of removeItems as string[]) { // "list:index"
    const [l, i] = key.split(':'); if (Array.isArray(pack[l])) pack[l][Number(i)] = null;
  }
  for (const l of ['model_answer', 'essential_points', 'regulations', 'technical_details', 'common_mistakes', 'follow_ups']) pack[l] = (pack[l] ?? []).filter(Boolean);
  const keep = new Set(pack.essential_points.map((e: any) => e.id)); pack.follow_ups = pack.follow_ups.filter((f: any) => f.targets.some((t: string) => keep.has(t)));
  if (pack.essential_points.length < 2 || !pack.model_answer.length) return NextResponse.json({ error: 'A pack needs a model answer and at least 2 sourced essential points before it can be approved.' }, { status: 400 });
  pack.insufficient = false;
  await q(`UPDATE reference_packs SET status='approved', approved_at=now(), approved_by='owner', pack=$2 WHERE id=$1`, [packId, JSON.stringify(pack)]);
  return NextResponse.json({ ok: true });
}
