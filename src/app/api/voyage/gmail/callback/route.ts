import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { gate } from '@/lib/voyage/core';
import { connect } from '@/lib/voyage/gmail';

export async function GET(req: Request) {
  const u = new URL(req.url); const back = (m: string) => NextResponse.redirect(new URL(`/voyage/settings?gmail=${encodeURIComponent(m)}`, u.origin));
  const g = await gate(); if (g) return back('VOYAGE is locked. Unlock it and try again.');
  if (u.searchParams.get('error')) return back(`Google said: ${u.searchParams.get('error')}`);
  const st = (await cookies()).get('voyage_oauth')?.value; if (!st || st !== u.searchParams.get('state')) return back('The sign-in could not be verified. Try again.');
  const r = await connect(u.searchParams.get('code') ?? '', `${u.origin}/api/voyage/gmail/callback`); return back(r.ok ? `connected ${r.email}` : r.error);
}
