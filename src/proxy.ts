import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, expectedToken } from './lib/auth';

// Personal-use lock: everything except the login page needs the passcode cookie.
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === '/login' || pathname === '/api/login') return NextResponse.next();
  if (req.cookies.get(COOKIE)?.value === (await expectedToken())) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  return NextResponse.redirect(new URL('/login', req.url));
}
export const config = { matcher: ['/((?!_next/|favicon.ico|worklets/).*)'] };
