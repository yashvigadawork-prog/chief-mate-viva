import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need } from '@/lib/hl';

// Owner can delete the raw audio at any time. Transcripts, scores and mastery history stay.
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'owner'); if ('deny' in a) return a.deny;
  await q(`DELETE FROM hl_audio WHERE session_id=$1`, [id]); await q(`UPDATE hl_sessions SET audio_deleted_at=now() WHERE session_id=$1`, [id]);
  return NextResponse.json({ ok: true });
}
