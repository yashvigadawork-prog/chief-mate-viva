import { NextResponse } from 'next/server';
import { runDaily } from '@/lib/daily-guides';

export const maxDuration = 300;

// Called by the GitHub schedule (3 times a day). Same secret as the audio-cleanup job. Makes answer guides until today's target is reached, then stops.
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  return NextResponse.json(await runDaily());
}
