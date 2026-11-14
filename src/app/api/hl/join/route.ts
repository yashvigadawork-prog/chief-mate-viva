import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { q } from '@/lib/db';
import { GUEST_COOKIE, pinHash, safeEq, sha } from '@/lib/hl';

// Guest examiner claims an invitation: link token + separate one-time PIN.
export async function POST(req: Request) {
  const { token = '', pin = '' } = await req.json().catch(() => ({}));
  const th = sha(String(token));
  const [inv] = await q<any>(`SELECT * FROM hl_invites WHERE token_hash=$1`, [th]);
  if (!inv) return NextResponse.json({ error: 'This invitation is not valid.' }, { status: 404 });
  if (inv.status === 'revoked') return NextResponse.json({ error: 'This invitation was cancelled by the owner.' }, { status: 403 });
  if (inv.status === 'locked') return NextResponse.json({ error: 'This invitation is locked after 5 wrong PIN attempts. Ask the owner for a new one.' }, { status: 403 });
  if (new Date(inv.expires_at) < new Date()) return NextResponse.json({ error: 'This invitation expired (they last 24 hours).' }, { status: 403 });
  if (inv.status === 'claimed') return NextResponse.json({ error: 'This invitation was already used on another browser.' }, { status: 403 });
  if (!safeEq(pinHash(String(pin), th), inv.pin_hash)) {
    const [u] = await q<any>(`UPDATE hl_invites SET failed_attempts=failed_attempts+1, status=CASE WHEN failed_attempts+1>=5 THEN 'locked' ELSE status END WHERE id=$1 AND status='active' RETURNING failed_attempts,status`, [inv.id]);
    const left = Math.max(0, 5 - (u?.failed_attempts ?? 5));
    return NextResponse.json({ error: u?.status === 'locked' ? 'Locked after 5 wrong PIN attempts.' : `Wrong PIN. ${left} attempt${left === 1 ? '' : 's'} left.` }, { status: 401 });
  }
  const secret = randomBytes(24).toString('hex');
  const ok = await q(`UPDATE hl_invites SET status='claimed', claimed_hash=$2, claimed_at=now() WHERE id=$1 AND status='active' RETURNING id`, [inv.id, sha(secret)]);
  if (!ok.length) return NextResponse.json({ error: 'This invitation was just used by someone else.' }, { status: 403 });
  const res = NextResponse.json({ ok: true, sessionId: inv.session_id });
  res.cookies.set(GUEST_COOKIE, `${inv.session_id}.${secret}`, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 48 });
  return res;
}
