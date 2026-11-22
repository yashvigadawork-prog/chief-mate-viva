import { q } from './db';
import { planSession, type Planned } from './select';
import { pickSwap, scoreOf, swapAllowed, FAIL_MEMORY_DAYS, type Cand } from './swap';

// Database side of picking for the human viva (the rules are in swap.ts). The columns are added here on first use, so a deploy never has to wait for a migration.
let ready: Promise<unknown> | null = null;
export const ensureSwapColumns = () => (ready ??= q(`ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS swap_count int NOT NULL DEFAULT 0`)
  .then(() => q(`ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS swapped_from jsonb NOT NULL DEFAULT '[]'`)).catch(() => { ready = null; }));

// Every active question in a topic, with what the picking rule needs to know about it.
export async function topicCandidates(topic: string, inViva: Set<number>, swappedOut: Set<number>): Promise<Cand[]> {
  const rows = await q<any>(`SELECT qu.id, qu.text, qu.kind,
      EXISTS (SELECT 1 FROM reference_packs p WHERE p.question_id=qu.id AND p.status='approved') AS approved,
      EXISTS (SELECT 1 FROM reference_packs p WHERE p.question_id=qu.id AND p.status='draft' AND (p.pack->>'insufficient')='false' AND (p.pack->'checks'->>'serious') IS DISTINCT FROM 'true') AS draft_ok,
      EXISTS (SELECT 1 FROM reference_packs p WHERE p.question_id=qu.id AND p.created_at > now() - ($2 || ' days')::interval AND (p.status='rejected' OR (p.status='draft' AND ((p.pack->>'insufficient')='true' OR (p.pack->'checks'->>'serious')='true')))) AS failed_recently,
      EXISTS (SELECT 1 FROM session_questions sq JOIN sessions s ON s.id=sq.session_id WHERE sq.question_id=qu.id AND sq.status='asked' AND s.status='completed') AS asked_before
    FROM questions qu WHERE qu.active AND qu.topic_code=$1`, [topic, String(FAIL_MEMORY_DAYS)]);
  return rows.map(r => ({ id: r.id, text: r.text, kind: r.kind, approved: r.approved, draftOk: r.draft_ok, failedRecently: r.failed_recently, askedBefore: r.asked_before, inViva: inViva.has(r.id), swappedOut: swappedOut.has(r.id) }));
}

export type SwapResult = { ok: true; from: { id: number; text: string }; to: { id: number; text: string; state: 'approved' | 'draft' | 'needs_pack' } } | { ok: false; error: string };

// Replaces the question in slot `ord` with the best other question from the same topic. Does the same two steps as the Replace action (kept separate so Replace is untouched).
export async function swapSlot(sessionId: string, ord: number): Promise<SwapResult> {
  await ensureSwapColumns();
  const [slot] = await q<any>(`SELECT id, question_id, topic_code, question_text, swap_count, swapped_from FROM session_questions WHERE session_id=$1 AND ord=$2`, [sessionId, ord]);
  if (!slot) return { ok: false, error: 'No such question.' };
  const [{ n }] = await q<{ n: number }>(`SELECT COALESCE(sum(swap_count),0)::int AS n FROM session_questions WHERE session_id=$1`, [sessionId]);
  const allowed = swapAllowed(slot.swap_count, n); if (!allowed.ok) return { ok: false, error: allowed.why };
  const out = new Set<number>(slot.swapped_from ?? []);
  for (let attempt = 0; attempt < 3; attempt++) { // a second swap running at the same moment may take the same question: the update below refuses a duplicate, and we pick again
    const inViva = new Set((await q<{ question_id: number }>(`SELECT question_id FROM session_questions WHERE session_id=$1`, [sessionId])).map(r => r.question_id));
    const pick = pickSwap(await topicCandidates(slot.topic_code, inViva, out));
    if (!pick) return { ok: false, error: 'No other suitable question is left in this topic. Use Replace to choose one yourself, or remove this question.' };
    const [x] = await q<any>(`SELECT id, topic_code, text, version FROM questions WHERE id=$1 AND active AND topic_code IS NOT NULL`, [pick.id]);
    if (!x) { out.add(pick.id); continue; }
    const [tm] = await q<any>(`SELECT times_asked FROM topic_mastery WHERE topic_code=$1`, [x.topic_code]);
    const done = await q(`UPDATE session_questions SET question_id=$3, topic_code=$4, question_text=$5, question_version=$6, times_asked_before=$7, is_repeat=false, swap_count=swap_count+1, swapped_from = swapped_from || to_jsonb($8::int)
      WHERE session_id=$1 AND ord=$2 AND NOT EXISTS (SELECT 1 FROM session_questions o WHERE o.session_id=$1 AND o.question_id=$3) RETURNING id`, [sessionId, ord, x.id, x.topic_code, x.text, x.version, tm?.times_asked ?? 0, slot.question_id]);
    if (done.length) return { ok: true, from: { id: slot.question_id, text: slot.question_text }, to: { id: x.id, text: x.text, state: pick.approved ? 'approved' : pick.draftOk ? 'draft' : 'needs_pack' } };
  }
  return { ok: false, error: 'Could not swap this question just now. Try again.' };
}

// The normal viva plan (weakest topics, repeats and new questions, exactly as before), then each NEW slot is improved inside its own topic: a question not asked before whose pack is
// already ready (or drafted) is preferred, and one whose pack failed recently is never kept. Repeat slots are left alone: they are repeats on purpose.
export async function planWithPacks(target: number, newRatio: number): Promise<{ planned: Planned[]; improved: number; repeatShortfall: number }> {
  const { planned, repeatShortfall } = await planSession(target, newRatio);
  const chosen = new Set(planned.map(p => p.question_id)); let improved = 0;
  for (const p of planned) {
    if (p.is_repeat) continue;
    const others = new Set([...chosen].filter(id => id !== p.question_id));
    const cands = await topicCandidates(p.topic_code, others, new Set());
    const current = cands.find(c => c.id === p.question_id), best = pickSwap(cands);
    if (!best || best.id === p.question_id) continue;
    const currentUsable = !!current && (current.approved || !current.failedRecently); // a question whose pack failed recently is never kept
    if (current && currentUsable && scoreOf(best) <= scoreOf(current)) continue;       // keep the planned one unless the other is really better
    const [x] = await q<any>(`SELECT id, text, kind, source_ref FROM questions WHERE id=$1`, [best.id]);
    chosen.delete(p.question_id); chosen.add(best.id); improved++;
    Object.assign(p, { question_id: x.id, text: x.text, kind: x.kind, source_ref: x.source_ref });
  }
  return { planned, improved, repeatShortfall };
}
