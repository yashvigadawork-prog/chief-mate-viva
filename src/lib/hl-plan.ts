import { q } from './db';
import { pickSwap, swapAllowed, FAIL_MEMORY_DAYS, type Cand } from './swap';

// Database side of the automatic swap (rules are in swap.ts). The columns are added here on first use, so a deploy never has to wait for a migration.
let ready: Promise<unknown> | null = null;
const ensure = () => (ready ??= q(`ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS swap_count int NOT NULL DEFAULT 0`)
  .then(() => q(`ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS swapped_from jsonb NOT NULL DEFAULT '[]'`)).catch(() => { ready = null; }));

export type SwapResult = { ok: true; from: { id: number; text: string }; to: { id: number; text: string; state: 'approved' | 'draft' | 'needs_pack' } } | { ok: false; error: string };

// Replaces the question in slot `ord` with the best other question from the same topic. Does the same two steps as the Replace action (kept separate so Replace is untouched).
export async function swapSlot(sessionId: string, ord: number): Promise<SwapResult> {
  await ensure();
  const [slot] = await q<any>(`SELECT id, question_id, topic_code, question_text, swap_count, swapped_from FROM session_questions WHERE session_id=$1 AND ord=$2`, [sessionId, ord]);
  if (!slot) return { ok: false, error: 'No such question.' };
  const [{ n }] = await q<{ n: number }>(`SELECT COALESCE(sum(swap_count),0)::int AS n FROM session_questions WHERE session_id=$1`, [sessionId]);
  const allowed = swapAllowed(slot.swap_count, n); if (!allowed.ok) return { ok: false, error: allowed.why };
  const out = new Set<number>(slot.swapped_from ?? []);
  for (let attempt = 0; attempt < 3; attempt++) { // a second swap running at the same moment may take the same question: the update below refuses a duplicate, and we pick again
    const inViva = new Set((await q<{ question_id: number }>(`SELECT question_id FROM session_questions WHERE session_id=$1`, [sessionId])).map(r => r.question_id));
    const rows = await q<any>(`SELECT qu.id, qu.text, qu.kind,
        EXISTS (SELECT 1 FROM reference_packs p WHERE p.question_id=qu.id AND p.status='approved') AS approved,
        EXISTS (SELECT 1 FROM reference_packs p WHERE p.question_id=qu.id AND p.status='draft' AND (p.pack->>'insufficient')='false') AS draft_ok,
        EXISTS (SELECT 1 FROM reference_packs p WHERE p.question_id=qu.id AND p.created_at > now() - ($2 || ' days')::interval AND (p.status='rejected' OR (p.status='draft' AND (p.pack->>'insufficient')='true'))) AS failed_recently
      FROM questions qu WHERE qu.active AND qu.topic_code=$1`, [slot.topic_code, String(FAIL_MEMORY_DAYS)]);
    const cands: Cand[] = rows.map(r => ({ id: r.id, text: r.text, kind: r.kind, approved: r.approved, draftOk: r.draft_ok, failedRecently: r.failed_recently, inViva: inViva.has(r.id), swappedOut: out.has(r.id) }));
    const pick = pickSwap(cands);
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
