import { NextResponse } from 'next/server';
import { q } from '@/lib/db';

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await q(`UPDATE sessions SET ended_at = COALESCE(ended_at, now()) WHERE id=$1 AND status='in_progress'`, [id]);
  return NextResponse.json({ ok: true });
}
