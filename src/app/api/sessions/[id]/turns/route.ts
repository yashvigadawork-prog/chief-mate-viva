import { NextResponse } from 'next/server';
import { q, tx } from '@/lib/db';

// Saves transcript lines. Safe to send twice (client_seq is unique), so retries cannot duplicate.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { turns = [] } = await req.json();
  if (!turns.length) return NextResponse.json({ saved: 0 });
  const sqs = await q<{ id: number; ord: number }>(`SELECT id, ord FROM session_questions WHERE session_id=$1`, [id]);
  const byOrd = new Map(sqs.map(r => [r.ord, r.id]));
  await tx(turns.map((t: any) => [
    `INSERT INTO turns(session_id,session_question_id,client_seq,role,text,kind,ts) VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::timestamptz, now())) ON CONFLICT (session_id,client_seq) DO NOTHING`,
    [id, byOrd.get(t.ord) ?? null, t.seq, t.role === 'examiner' ? 'examiner' : 'candidate', String(t.text).slice(0, 8000), t.kind ?? null, t.ts ?? null]]));
  return NextResponse.json({ saved: turns.length });
}
