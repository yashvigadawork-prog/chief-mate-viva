import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need } from '@/lib/hl';
import { buildState } from '@/lib/hl-state';

// Examiner actions. The server enforces the order of markers so a double tap cannot corrupt the record.
const NEXT: Record<string, string[]> = {
  ready: ['question_start', 'end_session'], asking: ['answer_start', 'next', 'end_session'], answering: ['answer_end', 'end_session'],
  between: ['followup_start', 'next', 'end_session'], followup_asking: ['answer_start', 'next', 'end_session'], followup_answering: ['answer_end', 'end_session'],
};
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'examiner'); if ('deny' in a) return a.deny;
  const b = await req.json(); const ms = Math.max(0, Math.round(Number(b.ms) || 0));
  const [h] = await q<any>(`SELECT * FROM hl_sessions WHERE session_id=$1`, [id]);
  const ev = (kind: string, sqId: number | null = null, fid: number | null = null, meta: any = {}) =>
    q(`INSERT INTO hl_events(session_id,kind,ms,session_question_id,followup_id,meta) VALUES ($1,$2,$3,$4,$5,$6)`, [id, kind, ms, sqId, fid, JSON.stringify(meta)]);
  const out: any = {};
  const closeOpen = async () => { const r = await q<any>(`UPDATE hl_segments SET end_ms=$2 WHERE session_id=$1 AND end_ms IS NULL RETURNING id`, [id, ms]); if (r.length) out.closedSegmentId = r[0].id; };
  const open = async (kind: string, speaker: string, sqId: number | null, fid: number | null) => {
    const [s] = await q<any>(`INSERT INTO hl_segments(session_id,session_question_id,followup_id,kind,start_ms,speaker) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, [id, sqId, fid, kind, ms, speaker]); out.openSegmentId = s.id; out.segmentKind = kind;
  };
  const bad = (m: string) => NextResponse.json({ error: m }, { status: 409 });
  try {
    switch (b.action) {
      case 'start_recording': {
        const c = await q(`SELECT role FROM hl_consents WHERE session_id=$1`, [id]);
        if (c.length < 2) return bad('Both the candidate and the examiner must consent before recording starts.');
        if (h.phase !== 'consent') return bad('Recording was already started.');
        await q(`UPDATE hl_sessions SET recording='on', phase='ready' WHERE session_id=$1`, [id]); await ev('rec_start');
        await q(`UPDATE sessions SET started_at=now() WHERE id=$1`, [id]); break; }
      case 'recorder_restart': { // the examiner's browser lost its recorder (reload, crash): a new audio part continues the same viva
        if (h.recording !== 'on' && h.recording !== 'paused') return bad('Not recording');
        await q(`UPDATE hl_sessions SET rec_part=rec_part+1, recording='on' WHERE session_id=$1`, [id]); await ev('rec_restart', null, null, { part: h.rec_part + 1 }); break; }
      case 'pause': if (h.recording !== 'on') return bad('Not recording'); await q(`UPDATE hl_sessions SET recording='paused' WHERE session_id=$1`, [id]); await ev('pause'); break;
      case 'resume': if (h.recording !== 'paused') return bad('Not paused'); await q(`UPDATE hl_sessions SET recording='on' WHERE session_id=$1`, [id]); await ev('resume'); break;
      case 'tick': {
        const [sq] = await q<any>(`SELECT id, checklist FROM session_questions WHERE session_id=$1 AND ord=$2`, [id, h.current_ord]); if (!sq) return bad('No current question');
        const set = new Set<string>(sq.checklist); b.on ? set.add(b.pointId) : set.delete(b.pointId);
        await q(`UPDATE session_questions SET checklist=$2 WHERE id=$1`, [sq.id, JSON.stringify([...set])]); break; }
      case 'comment': await q(`UPDATE session_questions SET examiner_comment=$3 WHERE session_id=$1 AND ord=$2`, [id, Number(b.ord) || h.current_ord, String(b.text ?? '').slice(0, 2000)]); break;
      case 'show_wording': await q(`UPDATE hl_sessions SET show_wording=$2 WHERE session_id=$1`, [id, !!b.on]); break;
      case 'question_start': case 'answer_start': case 'answer_end': case 'followup_start': case 'next': case 'end_session': {
        if (h.recording === 'paused') return bad('Resume the recording first.');
        if (h.recording !== 'on' && b.action !== 'end_session') return bad('Start the recording first.');
        if (!(NEXT[h.phase] ?? []).includes(b.action)) return bad(`That marker is not available right now (${h.phase}).`);
        const [sq] = await q<any>(`SELECT id FROM session_questions WHERE session_id=$1 AND ord=$2`, [id, b.action === 'question_start' ? Number(b.ord) : h.current_ord]);
        if (b.action === 'question_start') {
          if (!sq) return bad('No such question'); await closeOpen();
          await q(`UPDATE session_questions SET status='asked' WHERE id=$1`, [sq.id]); await q(`UPDATE hl_sessions SET phase='asking', current_ord=$2, current_followup=NULL WHERE session_id=$1`, [id, Number(b.ord)]);
          await ev('question_start', sq.id); await open('question', 'examiner', sq.id, null);
        } else if (b.action === 'answer_start') {
          await closeOpen(); const fu = h.phase === 'followup_asking';
          await q(`UPDATE hl_sessions SET phase=$2 WHERE session_id=$1`, [id, fu ? 'followup_answering' : 'answering']);
          await ev('answer_start', sq?.id ?? null, fu ? h.current_followup : null); await open(fu ? 'followup_a' : 'answer', 'candidate', sq?.id ?? null, fu ? h.current_followup : null);
        } else if (b.action === 'answer_end') {
          await closeOpen(); await q(`UPDATE hl_sessions SET phase='between' WHERE session_id=$1`, [id]); await ev('answer_end', sq?.id ?? null, h.current_followup);
        } else if (b.action === 'followup_start') {
          const text = String(b.text ?? '').trim().slice(0, 500); if (!text) return bad('Choose or type a follow-up question.');
          await closeOpen(); const src = ['prepared', 'checklist', 'ai', 'custom'].includes(b.source) ? b.source : 'custom';
          const [f] = await q<any>(`INSERT INTO hl_followups(session_question_id,ord,text,source) VALUES ($1,(SELECT COALESCE(max(ord),0)+1 FROM hl_followups WHERE session_question_id=$1),$2,$3) RETURNING id`, [sq.id, text, src]);
          await q(`UPDATE hl_sessions SET phase='followup_asking', current_followup=$2 WHERE session_id=$1`, [id, f.id]); await ev('followup_start', sq.id, f.id, { text, source: src });
          await open('followup_q', 'examiner', sq.id, f.id);
        } else if (b.action === 'next') {
          await closeOpen(); await q(`UPDATE hl_sessions SET phase='ready', current_followup=NULL WHERE session_id=$1`, [id]); await ev('next', sq?.id ?? null);
        } else {
          await closeOpen(); await q(`UPDATE hl_sessions SET phase='review', recording='stopped', rec_ms=$2 WHERE session_id=$1`, [id, ms]); await q(`UPDATE sessions SET ended_at=now() WHERE id=$1`, [id]); await ev('end_session'); out.ended = true;
        }
        break; }
      default: return bad('Unknown action');
    }
  } catch (e: any) { return NextResponse.json({ error: String(e.message) }, { status: 500 }); }
  return NextResponse.json({ ...out, state: await buildState(id, 'examiner', false) });
}
