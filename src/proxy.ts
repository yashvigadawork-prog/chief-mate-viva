import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, expectedToken } from './lib/auth';

// Personal-use lock: everything except the login page needs the passcode cookie.
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === '/login' || pathname === '/api/login' || pathname.startsWith('/join/') || pathname === '/api/hl/join' || pathname === '/api/cron/retention' || pathname === '/api/cron/daily-guides' || ['/about', '/privacy', '/terms'].includes(pathname)) return NextResponse.next();
  // A guest examiner holds only an invitation cookie; every human-led page and API checks it for its own session.
  if (req.cookies.get('hl_guest')?.value && (pathname.startsWith('/human/') || pathname.startsWith('/api/hl/'))) return NextResponse.next();
  if (req.cookies.get(COOKIE)?.value === (await expectedToken())) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  return NextResponse.redirect(new URL('/login', req.url));
}
export const config = { matcher: ['/((?!_next/|favicon.ico|worklets/).*)'] };
