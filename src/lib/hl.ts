import { cookies } from 'next/headers';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { COOKIE, expectedToken } from './auth';
import { q } from './db';

export const GUEST_COOKIE = 'hl_guest';
export const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export type Role = 'owner' | 'guest';

// owner = the account holder (also the candidate). guest = an invited examiner, valid for ONE session only.
export async function roleFor(sessionId: string): Promise<Role | null> {
  const c = await cookies();
  if (c.get(COOKIE)?.value === (await expectedToken())) return 'owner';
  const g = c.get(GUEST_COOKIE)?.value; if (!g) return null;
  const [sid, secret] = g.split('.');
  if (sid !== sessionId || !secret) return null;
  const r = await q(`SELECT 1 FROM hl_invites WHERE session_id=$1 AND status='claimed' AND claimed_hash=$2 AND claimed_at > now() - interval '48 hours'`, [sessionId, sha(secret)]);
  return r.length ? 'guest' : null;
}
// Returns the role, or a ready-made refusal. mode 'examiner' = owner or guest; 'owner' = owner only.
export async function need(sessionId: string, who: 'examiner' | 'owner'): Promise<{ role: Role } | { deny: NextResponse }> {
  const role = await roleFor(sessionId);
  if (!role || (who === 'owner' && role !== 'owner')) return { deny: NextResponse.json({ error: 'Not allowed' }, { status: 403 }) };
  const [s] = await q(`SELECT 1 FROM sessions WHERE id=$1 AND mode='human'`, [sessionId]);
  if (!s) return { deny: NextResponse.json({ error: 'No such viva' }, { status: 404 }) };
  return { role };
}
export const newInvite = () => ({ token: randomBytes(24).toString('base64url'), pin: String(randomInt(100000, 1000000)) });
export const pinHash = (pin: string, tokenHash: string) => sha(`${pin}:${tokenHash}`);
export const safeEq = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function isOwner() { return (await cookies()).get(COOKIE)?.value === (await expectedToken()); }
