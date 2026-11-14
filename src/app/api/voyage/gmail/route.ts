import { NextResponse } from 'next/server';
import { gate } from '@/lib/voyage/core';
import { disconnect, status, syncReplies } from '@/lib/voyage/gmail';
export async function POST(req: Request) {
  const g = await gate(); if (g) return g; const b = await req.json().catch(() => ({}));
  if (b.action === 'disconnect') { await disconnect(); return NextResponse.json({ ok: true }); }
  if (b.action === 'sync') { const r = await syncReplies(); return NextResponse.json(r, { status: r.ok ? 200 : 502 }); }
  return NextResponse.json(await status());
}
