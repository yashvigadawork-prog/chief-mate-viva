import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need, roleFor } from '@/lib/hl';

// Tiny signalling channel for the remote audio call (WebRTC offer/answer/ice), polled by both sides.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { to, kind, payload } = await req.json();
  const a = await need(id, to === 'examiner' ? 'owner' : 'examiner'); if ('deny' in a) return a.deny;   // only the other side may send
  await q(`INSERT INTO hl_signals(session_id,to_role,kind,payload) VALUES ($1,$2,$3,$4)`, [id, to, kind, JSON.stringify(payload ?? {})]);
  return NextResponse.json({ ok: true });
}
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const u = new URL(req.url); const me = u.searchParams.get('as') === 'candidate' ? 'candidate' : 'examiner';
  const a = await need(id, me === 'candidate' ? 'owner' : 'examiner'); if ('deny' in a) return a.deny;
  const rows = await q(`SELECT id, kind, payload FROM hl_signals WHERE session_id=$1 AND to_role=$2 AND id>$3 ORDER BY id`, [id, me, Number(u.searchParams.get('after') ?? 0)]);
  return NextResponse.json({ signals: rows });
}
