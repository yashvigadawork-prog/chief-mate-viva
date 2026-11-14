import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need } from '@/lib/hl';

// Candidate consent can only come from the candidate's own (owner) account; examiner consent from the examiner.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { role } = await req.json();
  const a = await need(id, role === 'candidate' ? 'owner' : 'examiner'); if ('deny' in a) return a.deny;
  if (role !== 'candidate' && role !== 'examiner') return NextResponse.json({ error: 'Bad role' }, { status: 400 });
  await q(`INSERT INTO hl_consents(session_id,role) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, role]);
  return NextResponse.json({ ok: true });
}
