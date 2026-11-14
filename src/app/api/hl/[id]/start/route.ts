import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need } from '@/lib/hl';

// Freezes the question wording and the approved pack for every question, then opens the consent step.
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'examiner'); if ('deny' in a) return a.deny;
  const [h] = await q<any>(`SELECT phase FROM hl_sessions WHERE session_id=$1`, [id]);
  if (h.phase !== 'prepare') return NextResponse.json({ error: 'Already started' }, { status: 409 });
  const rows = await q<any>(`SELECT sq.id, sq.ord, sq.question_id, (SELECT id FROM reference_packs rp WHERE rp.question_id=sq.question_id AND status='approved' ORDER BY pack_version DESC LIMIT 1) AS pack_id FROM session_questions sq WHERE sq.session_id=$1 ORDER BY ord`, [id]);
  if (!rows.length) return NextResponse.json({ error: 'No questions selected' }, { status: 400 });
  const missing = rows.filter(r => !r.pack_id).map(r => r.ord);
  if (missing.length) return NextResponse.json({ error: `Questions ${missing.join(', ')} have no approved reference pack. Only approved questions can be used.` }, { status: 400 });
  for (const r of rows) await q(`UPDATE session_questions SET pack_id=$2, pack_snapshot=(SELECT pack FROM reference_packs WHERE id=$2), question_version=(SELECT question_version FROM reference_packs WHERE id=$2) WHERE id=$1`, [r.id, r.pack_id]);
  await q(`UPDATE hl_sessions SET phase='consent' WHERE session_id=$1`, [id]);
  await q(`UPDATE sessions SET main_q_target=$2 WHERE id=$1`, [id, rows.length]);
  return NextResponse.json({ ok: true });
}
