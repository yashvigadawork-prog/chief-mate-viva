import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need, newInvite, pinHash, sha } from '@/lib/hl';

// Owner only. The PIN is shown once here and stored only as a hash.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'owner'); if ('deny' in a) return a.deny;
  const { action } = await req.json().catch(() => ({}));
  await q(`UPDATE hl_invites SET status='revoked' WHERE session_id=$1 AND status IN ('active','claimed')`, [id]);
  if (action === 'revoke') return NextResponse.json({ revoked: true });
  const { token, pin } = newInvite(), th = sha(token);
  await q(`INSERT INTO hl_invites(session_id,token_hash,pin_hash,expires_at) VALUES ($1,$2,$3, now() + interval '24 hours')`, [id, th, pinHash(pin, th)]);
  return NextResponse.json({ path: `/join/${token}`, pin, hours: 24 });
}
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'owner'); if ('deny' in a) return a.deny;
  const [i] = await q(`SELECT status, failed_attempts, expires_at, claimed_at FROM hl_invites WHERE session_id=$1 ORDER BY id DESC LIMIT 1`, [id]);
  return NextResponse.json({ invite: i ?? null });
}
