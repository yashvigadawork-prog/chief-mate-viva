import { q } from './db';

// One builder for what each person may see. Private material (packs, checklist, follow-ups, other questions)
// is added ONLY for the examiner view and only when the screen is not covered.
export async function buildState(id: string, view: 'examiner' | 'candidate', covered: boolean) {
  const [h] = await q<any>(`SELECT h.*, s.duration_min, s.status AS session_status FROM hl_sessions h JOIN sessions s ON s.id=h.session_id WHERE h.session_id=$1`, [id]);
  const consents = await q<{ role: string }>(`SELECT role FROM hl_consents WHERE session_id=$1`, [id]);
  const [{ ms }] = await q<{ ms: number }>(`SELECT COALESCE(max(ms),0)::int AS ms FROM hl_events WHERE session_id=$1`, [id]);
  const qs = await q<any>(`SELECT sq.id, sq.ord, sq.question_text, sq.topic_code, sq.status FROM session_questions sq WHERE sq.session_id=$1 ORDER BY ord`, [id]);
  const cur = qs.find(x => x.ord === h.current_ord);
  const base: any = {
    phase: h.phase, recording: h.recording, arrangement: h.arrangement, ord: h.current_ord, total: qs.length, followup: h.current_followup,
    candidateName: h.candidate_name, examinerName: h.examiner_name, showWording: h.show_wording, aiEnabled: h.ai_enabled, recPart: h.rec_part, lastMs: ms, durationMin: h.duration_min,
    consent: { candidate: consents.some(c => c.role === 'candidate'), examiner: consents.some(c => c.role === 'examiner') },
    asked: qs.filter(x => x.status === 'asked').length,
  };
  if (view === 'candidate') { if (h.show_wording && cur && ['asking', 'answering'].includes(h.phase)) base.wording = cur.question_text; return base; }
  if (covered) return { ...base, covered: true };
  const full = qs.length && cur ? (await q<any>(`SELECT pack_snapshot, checklist, examiner_comment FROM session_questions WHERE id=$1`, [cur.id]))[0] : null;
  const followups = cur ? await q<any>(`SELECT id, ord, text, source FROM hl_followups WHERE session_question_id=$1 ORDER BY ord`, [cur.id]) : [];
  const segs = await q<any>(`SELECT id, session_question_id, followup_id, kind, start_ms, end_ms FROM hl_segments WHERE session_id=$1 ORDER BY id`, [id]);
  const pack = full?.pack_snapshot ?? null;
  const ticked: string[] = full?.checklist ?? [];
  const asked = new Set(followups.map((f: any) => f.text));
  // Intelligent follow-ups without any AI: the approved pack's prepared follow-ups that test essential points the candidate has NOT yet hit.
  const suggested = pack ? pack.follow_ups.filter((f: any) => !asked.has(f.text) && f.targets.some((t: string) => !ticked.includes(t))) : [];
  return { ...base, questions: qs.map(x => ({ ord: x.ord, text: x.question_text, topic: x.topic_code, status: x.status })), current: cur ? { id: cur.id, ord: cur.ord, text: cur.question_text, topic: cur.topic_code, pack, ticked, comment: full?.examiner_comment ?? '', followups, suggested } : null, segments: segs };
}
