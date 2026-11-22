import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need } from '@/lib/hl';
import { planSession } from '@/lib/select';
import { ensureApprovalColumn } from '@/lib/hl-pack';
import { swapSlot, planWithPacks, ensureSwapColumns, type SwapResult } from '@/lib/hl-plan';

export const maxDuration = 60;

// How often a question was asked in a finished viva, and when last (drives the "New" / "Used before" tags). Same meaning as "asked before" in swap.ts.
const USED = (qid: string) => `(SELECT count(*)::int FROM session_questions u JOIN sessions us ON us.id=u.session_id WHERE u.question_id=${qid} AND u.status='asked' AND us.status='completed') AS used_count,
  (SELECT max(COALESCE(us.ended_at, us.started_at)) FROM session_questions u JOIN sessions us ON us.id=u.session_id WHERE u.question_id=${qid} AND u.status='asked' AND us.status='completed') AS last_used`;
const PACKF = (qid: string) => `(SELECT status FROM reference_packs rp WHERE rp.question_id=${qid} ORDER BY (status='approved') DESC, pack_version DESC LIMIT 1) AS pack_status,
  (SELECT (pack->>'insufficient')='true' FROM reference_packs rp WHERE rp.question_id=${qid} ORDER BY (status='approved') DESC, pack_version DESC LIMIT 1) AS pack_insufficient,
  (SELECT approved_by FROM reference_packs rp WHERE rp.question_id=${qid} ORDER BY (status='approved') DESC, pack_version DESC LIMIT 1) AS approved_by,
  (SELECT (pack->'checks'->>'serious')='true' FROM reference_packs rp WHERE rp.question_id=${qid} ORDER BY (status='approved') DESC, pack_version DESC LIMIT 1) AS pack_serious`;

const LIST = `SELECT sq.ord, sq.question_id, sq.question_text AS text, sq.topic_code, t.title AS topic_title, sq.is_repeat, sq.times_asked_before, qu.kind, qu.source_ref,
  (SELECT status FROM reference_packs rp WHERE rp.question_id=sq.question_id ORDER BY (status='approved') DESC, pack_version DESC LIMIT 1) AS pack_status,
  (SELECT id FROM reference_packs rp WHERE rp.question_id=sq.question_id ORDER BY (status='approved') DESC, pack_version DESC LIMIT 1) AS pack_id,
  (SELECT (pack->>'insufficient')='true' FROM reference_packs rp WHERE rp.question_id=sq.question_id ORDER BY (status='approved') DESC, pack_version DESC LIMIT 1) AS pack_insufficient,
  sq.swap_count, ${USED('sq.question_id')},
  (SELECT approved_by FROM reference_packs rp WHERE rp.question_id=sq.question_id ORDER BY (status='approved') DESC, pack_version DESC LIMIT 1) AS approved_by,
  (SELECT (pack->'checks'->>'serious')='true' FROM reference_packs rp WHERE rp.question_id=sq.question_id ORDER BY (status='approved') DESC, pack_version DESC LIMIT 1) AS pack_serious,
  COALESCE(tm.status,'Not yet tested') AS mastery
  FROM session_questions sq JOIN questions qu ON qu.id=sq.question_id JOIN topics t ON t.code=sq.topic_code LEFT JOIN topic_mastery tm ON tm.topic_code=sq.topic_code
  WHERE sq.session_id=$1 ORDER BY sq.ord`;

async function renumber(id: string) {
  await q(`UPDATE session_questions s SET ord = n.r FROM (SELECT id, row_number() OVER (ORDER BY ord) AS r FROM session_questions WHERE session_id=$1) n WHERE s.id=n.id AND s.session_id=$1`, [id]);
}
async function setQ(id: string, ord: number, qid: number) {
  const [x] = await q<any>(`SELECT id, topic_code, text, version FROM questions WHERE id=$1 AND active AND topic_code IS NOT NULL`, [qid]);
  if (!x) throw new Error('Question not available');
  const [tm] = await q<any>(`SELECT times_asked FROM topic_mastery WHERE topic_code=$1`, [x.topic_code]);
  return [x, tm?.times_asked ?? 0];
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'examiner'); if ('deny' in a) return a.deny; await ensureSwapColumns(); await ensureApprovalColumn();
  const sq = new URL(req.url).searchParams.get('search');
  const term = `%${new URL(req.url).searchParams.get('term') ?? ''}%`;
  if (new URL(req.url).searchParams.get('ready') === '1') { // "Ready to use": questions whose answer guide is approved or waiting for a check, not-yet-used ones first
    const rows = await q(`SELECT * FROM (SELECT qu.id, qu.text, qu.topic_code, qu.kind, ${PACKF('qu.id')}, ${USED('qu.id')},
        EXISTS (SELECT 1 FROM session_questions sq WHERE sq.session_id=$1 AND sq.question_id=qu.id) AS in_viva
      FROM questions qu WHERE qu.active AND qu.topic_code IS NOT NULL AND (qu.text ILIKE $2 OR qu.topic_code ILIKE $2)) g
      WHERE pack_status='approved' OR (pack_status='draft' AND pack_insufficient=false AND pack_serious IS NOT TRUE)
      ORDER BY (used_count>0), (pack_status<>'approved'), (kind<>'supplied'), length(text) LIMIT 80`, [id, term]);
    return NextResponse.json({ results: rows });
  }
  if (sq != null) {
    const rows = await q(`SELECT qu.id, qu.text, qu.topic_code, qu.kind, ${PACKF('qu.id')}, ${USED('qu.id')},
      EXISTS (SELECT 1 FROM session_questions sq WHERE sq.session_id=$2 AND sq.question_id=qu.id) AS in_viva
      FROM questions qu WHERE qu.active AND qu.topic_code IS NOT NULL AND (qu.text ILIKE $1 OR qu.topic_code ILIKE $1) ORDER BY (qu.kind='supplied') DESC, length(qu.text) LIMIT 25`, [`%${sq}%`, id]);
    return NextResponse.json({ results: rows });
  }
  return NextResponse.json({ questions: await q(LIST, [id]) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'examiner'); if ('deny' in a) return a.deny; await ensureSwapColumns(); await ensureApprovalColumn();
  const [h] = await q<any>(`SELECT phase FROM hl_sessions WHERE session_id=$1`, [id]);
  if (h.phase !== 'prepare') return NextResponse.json({ error: 'The viva has already started' }, { status: 409 });
  const b = await req.json(); let swapped: SwapResult | null = null;
  try {
    if (b.action === 'regenerate') {
      const [s] = await q<any>(`SELECT main_q_target, new_ratio FROM sessions WHERE id=$1`, [id]);
      const { planned } = await planSession(s.main_q_target, s.new_ratio);
      await q(`DELETE FROM session_questions WHERE session_id=$1`, [id]);
      for (const [i, p] of planned.entries()) await q(`INSERT INTO session_questions(session_id,ord,question_id,topic_code,is_repeat,times_asked_before,question_text,question_version) VALUES ($1,$2,$3,$4,$5,$6,$7,(SELECT version FROM questions WHERE id=$3))`, [id, i + 1, p.question_id, p.topic_code, p.is_repeat, p.times_asked_before, p.text]);
    } else if (b.action === 'auto_setup') { // "Make me a viva": the normal plan, but new slots prefer questions not asked before whose pack is already ready. Owner only. Regenerate is untouched.
      const o = await need(id, 'owner'); if ('deny' in o) return o.deny;
      const [s] = await q<any>(`SELECT main_q_target, new_ratio FROM sessions WHERE id=$1`, [id]);
      const { planned } = await planWithPacks(s.main_q_target, s.new_ratio);
      await q(`DELETE FROM session_questions WHERE session_id=$1`, [id]);
      for (const [i, p] of planned.entries()) await q(`INSERT INTO session_questions(session_id,ord,question_id,topic_code,is_repeat,times_asked_before,question_text,question_version) VALUES ($1,$2,$3,$4,$5,$6,$7,(SELECT version FROM questions WHERE id=$3))`, [id, i + 1, p.question_id, p.topic_code, p.is_repeat, p.times_asked_before, p.text]);
    } else if (b.action === 'swap') { // automatic swap: owner only, because each swap can lead to another pack being drafted
      const o = await need(id, 'owner'); if ('deny' in o) return o.deny;
      swapped = await swapSlot(id, Number(b.ord)); if (!swapped.ok) return NextResponse.json({ error: swapped.error }, { status: 409 });
    } else if (b.action === 'replace') {
      const [x, n] = await setQ(id, b.ord, b.questionId);
      await q(`UPDATE session_questions SET question_id=$3, topic_code=$4, question_text=$5, question_version=$6, times_asked_before=$7, is_repeat=false WHERE session_id=$1 AND ord=$2`, [id, b.ord, x.id, x.topic_code, x.text, x.version, n]);
    } else if (b.action === 'add') {
      const [x, n] = await setQ(id, 0, b.questionId);
      await q(`INSERT INTO session_questions(session_id,ord,question_id,topic_code,is_repeat,times_asked_before,question_text,question_version) VALUES ($1,(SELECT COALESCE(max(ord),0)+1 FROM session_questions WHERE session_id=$1),$2,$3,false,$4,$5,$6)`, [id, x.id, x.topic_code, n, x.text, x.version]);
    } else if (b.action === 'remove') {
      await q(`DELETE FROM session_questions WHERE session_id=$1 AND ord=$2`, [id, b.ord]); await renumber(id);
    } else if (b.action === 'move') {
      const o = Number(b.ord), t = b.dir === 'up' ? o - 1 : o + 1;
      await q(`UPDATE session_questions SET ord = CASE WHEN ord=$2 THEN $3 ELSE $2 END WHERE session_id=$1 AND ord IN ($2,$3)`, [id, o, t]);
    } else return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e: any) { return NextResponse.json({ error: String(e.message) }, { status: 400 }); }
  return NextResponse.json({ questions: await q(LIST, [id]), ...(swapped ? { swap: swapped } : {}) });
}
