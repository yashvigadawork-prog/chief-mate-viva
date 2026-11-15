import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { connect } from '@/lib/voyage/gmail';

export async function GET(req: Request) {
  const u = new URL(req.url); const back = (m: string) => NextResponse.redirect(new URL(`/voyage/setup?gmail=${encodeURIComponent(m)}`, u.origin));
  // The start route is behind the VOYAGE password and set the state cookie, so a matching state proves this flow began there.
  const fail = (m: string) => { console.error('gmail connect failed:', m); return back(m); };
  if (u.searchParams.get('error')) return fail(`Google said: ${u.searchParams.get('error')}`);
  const st = (await cookies()).get('voyage_oauth')?.value; if (!st || st !== u.searchParams.get('state')) return fail('The sign-in could not be verified (the start cookie was missing or different). Try again.');
  const r = await connect(u.searchParams.get('code') ?? '', `${u.origin}/api/voyage/gmail/callback`); return r.ok ? back(`connected ${r.email}`) : fail(r.error);
}
