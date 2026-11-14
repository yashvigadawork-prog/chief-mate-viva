import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { gate } from '@/lib/voyage/core';
import { authUrl, oauthConfigured } from '@/lib/voyage/gmail';

// Google's own consent screen. The app never sees or stores the Gmail password.
export async function GET(req: Request) {
  const g = await gate(); if (g) return g; if (!oauthConfigured()) return NextResponse.json({ error: 'Google sign-in is not set up yet (GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET).' }, { status: 503 });
  const u = new URL(req.url); const state = randomBytes(16).toString('hex'); const res = NextResponse.redirect(authUrl(`${u.origin}/api/voyage/gmail/callback`, state));
  res.cookies.set('voyage_oauth', state, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/voyage/gmail', maxAge: 600 }); return res;
}
