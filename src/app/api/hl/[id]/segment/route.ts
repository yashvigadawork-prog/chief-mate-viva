import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need } from '@/lib/hl';

// Speaker and transcript corrections. Manual correction is authoritative and every change is kept in hl_corrections.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'examiner'); if ('deny' in a) return a.deny;
  const b = await req.json();
  const [s] = await q<any>(`SELECT * FROM hl_segments WHERE id=$1 AND session_id=$2`, [b.segmentId, id]); if (!s) return NextResponse.json({ error: 'No such segment' }, { status: 404 });
  const [sess] = await q<any>(`SELECT status FROM sessions WHERE id=$1`, [id]); if (sess.status === 'completed') return NextResponse.json({ error: 'This viva is completed and locked.' }, { status: 409 });
  const log = (f: string, o: unknown, n: unknown) => q(`INSERT INTO hl_corrections(segment_id,field,old_value,new_value) VALUES ($1,$2,$3,$4)`, [s.id, f, o == null ? null : String(o), n == null ? null : String(n)]);
  if (b.speaker && ['examiner', 'candidate'].includes(b.speaker) && b.speaker !== s.speaker) { await q(`UPDATE hl_segments SET speaker=$2, speaker_source='manual' WHERE id=$1`, [s.id, b.speaker]); await log('speaker', s.speaker, b.speaker); }
  if (typeof b.transcript === 'string') {
    const t = b.transcript.slice(0, 20000);
    if (b.machine) { // result of local transcription: remember the original, mark as machine-made and unreviewed
      await q(`UPDATE hl_segments SET transcript=$2, transcript_original=$2, transcript_status='machine', reviewed=false WHERE id=$1`, [s.id, t]);
    } else if (t !== (s.transcript ?? '')) { await q(`UPDATE hl_segments SET transcript=$2, transcript_status='edited', reviewed=false WHERE id=$1`, [s.id, t]); await log('transcript', s.transcript, t); }
  }
  if (typeof b.reviewed === 'boolean') await q(`UPDATE hl_segments SET reviewed=$2 WHERE id=$1`, [s.id, b.reviewed]);
  return NextResponse.json({ ok: true });
}
