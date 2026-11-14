import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { VOICE_NAMES } from '@/lib/voices';

export async function POST(req: Request) {
  const { name } = await req.json();
  if (!VOICE_NAMES.includes(name)) return NextResponse.json({ error: 'Unknown voice' }, { status: 400 });
  await q(`INSERT INTO app_config(key,value) VALUES ('voice',$1) ON CONFLICT (key) DO UPDATE SET value=$1`, [JSON.stringify({ name })]);
  return NextResponse.json({ ok: true });
}
