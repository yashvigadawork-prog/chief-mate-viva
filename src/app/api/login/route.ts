import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { COOKIE, expectedToken } from '@/lib/auth';

export async function POST(req: Request) {
  const { passcode = '' } = await req.json().catch(() => ({}));
  const a = Buffer.from(String(passcode)), b = Buffer.from(process.env.APP_PASSCODE ?? '');
  if (!b.length || a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: 'Wrong passcode' }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await expectedToken(), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 90 });
  return res;
}
