import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need } from '@/lib/hl';
import { finalizeHuman } from '@/lib/hl-finalize';

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'examiner'); if ('deny' in a) return a.deny;
  const [h] = await q<any>(`SELECT phase FROM hl_sessions WHERE session_id=$1`, [id]); if (h.phase !== 'review') return NextResponse.json({ error: 'The viva is not in the review stage.' }, { status: 409 });
  const [n] = await q<any>(`SELECT count(DISTINCT session_question_id)::int AS n FROM question_scores qs JOIN session_questions sq ON sq.id=qs.session_question_id WHERE sq.session_id=$1 AND qs.score IS NOT NULL`, [id]);
  if (!n.n) return NextResponse.json({ error: 'Score at least one question before completing.' }, { status: 400 });
  const r = await finalizeHuman(id); return NextResponse.json(r, { status: r.ok ? 200 : 409 });
}
