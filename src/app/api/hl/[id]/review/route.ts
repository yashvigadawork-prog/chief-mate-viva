import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need } from '@/lib/hl';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'examiner'); if ('deny' in a) return a.deny;
  const [h] = await q<any>(`SELECT h.*, s.status AS session_status, s.overall_comment, s.started_at FROM hl_sessions h JOIN sessions s ON s.id=h.session_id WHERE h.session_id=$1`, [id]);
  const cats = await q(`SELECT key,tier,name,descriptor FROM rubric_categories WHERE active ORDER BY tier,sort`);
  const qs = await q<any>(`SELECT sq.id, sq.ord, sq.question_text, sq.topic_code, t.title AS topic_title, sq.pack_snapshot, sq.checklist, sq.examiner_comment, sq.status, sq.tech_mean, sq.mastery_change, sq.question_version, sq.pack_id
    FROM session_questions sq JOIN topics t ON t.code=sq.topic_code WHERE sq.session_id=$1 AND sq.status='asked' ORDER BY sq.ord`, [id]);
  const segs = await q(`SELECT id, session_question_id, followup_id, kind, start_ms, end_ms, speaker, speaker_source, transcript, transcript_original, transcript_status, reviewed,
    EXISTS (SELECT 1 FROM hl_audio WHERE segment_id=hl_segments.id) AS has_audio FROM hl_segments WHERE session_id=$1 ORDER BY start_ms, id`, [id]);
  const fus = await q(`SELECT f.id, f.session_question_id, f.ord, f.text, f.source FROM hl_followups f JOIN session_questions sq ON sq.id=f.session_question_id WHERE sq.session_id=$1 ORDER BY f.ord`, [id]);
  const scores = await q(`SELECT qs.session_question_id, qs.category_key, qs.score, qs.explanation FROM question_scores qs JOIN session_questions sq ON sq.id=qs.session_question_id WHERE sq.session_id=$1`, [id]);
  const t2 = await q(`SELECT category_key, score, explanation FROM session_scores WHERE session_id=$1`, [id]);
  const ai = await q(`SELECT * FROM hl_ai WHERE session_id=$1 ORDER BY id`, [id]);
  const parts = await q(`SELECT DISTINCT part FROM hl_audio WHERE session_id=$1 AND segment_id IS NULL ORDER BY part`, [id]);
  const events = await q(`SELECT kind, ms, meta, at FROM hl_events WHERE session_id=$1 ORDER BY id`, [id]);
  return NextResponse.json({ h, cats, qs, segs, fus, scores, t2, ai, fullParts: parts.map((p: any) => p.part), events });
}
