import { NextResponse } from 'next/server';
import { checkPassword, makeCookie, pwState, setPassword, VC, voyageOk } from '@/lib/voyage/core';

// Needs the normal app login (proxy.ts) AND, to change anything, the VOYAGE password itself.
// The cookie is Lax, not Strict: Strict is not sent when Google redirects back after Gmail sign-in, which locked the user out mid-connect.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({})); const pw = String(b.password ?? ''); const st = await pwState();
  const res = (j: any, s = 200) => NextResponse.json(j, { status: s });
  const issue = async (r: NextResponse) => { const c = await makeCookie(); r.cookies.set(VC, c.value, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 12 * 3600 }); return r; };
  if (b.action === 'set') { if (st.isSet) return res({ error: 'A VOYAGE password already exists.' }, 409); if (pw.length < 10) return res({ error: 'Use at least 10 characters.' }, 400); await setPassword(pw); return issue(res({ ok: true })); }
  if (b.action === 'unlock') { const r = await checkPassword(pw); if (r === 'ok') return issue(res({ ok: true })); return res({ error: r === 'locked' ? 'Too many wrong attempts. Try again in 15 minutes.' : r === 'unset' ? 'No password is set yet.' : 'Wrong password.' }, r === 'locked' ? 429 : 401); }
  if (b.action === 'lock') { const r = res({ ok: true }); r.cookies.set(VC, '', { path: '/', maxAge: 0 }); return r; }
  if (b.action === 'change') { if (!(await voyageOk())) return res({ error: 'Locked' }, 401); if ((await checkPassword(String(b.current ?? ''))) !== 'ok') return res({ error: 'Current password is wrong.' }, 401); if (pw.length < 10) return res({ error: 'Use at least 10 characters.' }, 400); await setPassword(pw); return issue(res({ ok: true })); }
  return res({ error: 'Unknown action' }, 400);
}
