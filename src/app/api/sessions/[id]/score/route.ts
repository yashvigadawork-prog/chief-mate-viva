import { NextResponse } from 'next/server';
import { scoreSession } from '@/lib/scoring';

export const maxDuration = 300;

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return NextResponse.json(await scoreSession(id));
}
