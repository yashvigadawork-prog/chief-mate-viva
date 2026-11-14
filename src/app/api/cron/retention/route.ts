import { NextResponse } from 'next/server';
import { q } from '@/lib/db';

// Daily job: deletes raw audio older than each viva's retention period. Transcripts, scores and mastery are untouched.
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  const due = await q<{ session_id: string }>(`SELECT h.session_id FROM hl_sessions h JOIN sessions s ON s.id=h.session_id WHERE h.audio_deleted_at IS NULL AND s.started_at + (h.retention_days || ' days')::interval < now() AND EXISTS (SELECT 1 FROM hl_audio a WHERE a.session_id=h.session_id)`);
  for (const d of due) { await q(`DELETE FROM hl_audio WHERE session_id=$1`, [d.session_id]); await q(`UPDATE hl_sessions SET audio_deleted_at=now() WHERE session_id=$1`, [d.session_id]); }
  return NextResponse.json({ deleted: due.length });
}
