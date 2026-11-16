import { NextResponse } from 'next/server';
import { logUsage } from '@/lib/ai';

// The browser reports what the live voice session used (Google reports it on the live connection, not to the server).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const u = await req.json();
  await logUsage({ task: 'live_exam', model: process.env.GEMINI_LIVE_MODEL, sessionId: id, input: Number(u.prompt) || 0, output: Number(u.response) || 0, total: Number(u.total) || 0,
    note: JSON.stringify({ messages: u.n, maxTotal: u.max, last: u.last }).slice(0, 1500) });
  return NextResponse.json({ ok: true });
}
