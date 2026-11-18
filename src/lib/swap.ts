// Automatic swap: when a question's pack can't be built from the sources, put in the next-best question from the SAME topic, so the owner never has to choose a replacement.
// Pure (no database) so every rule can be tested. The database side is in hl-plan.ts.
export const SWAP_CAP_PER_QUESTION = 2; // swaps for one slot
export const SWAP_CAP_PER_VIVA = 6;     // swaps in one viva: bounds the extra Google requests (each swap may need one more pack)
export const FAIL_MEMORY_DAYS = 14;     // a question whose pack failed is not offered again for this long (it can still be drafted again by hand)

export type Cand = {
  id: number; text: string; kind: string;
  approved: boolean;        // has an approved pack: ready at once, no drafting
  draftOk: boolean;         // has a draft that is NOT insufficient: needs review, no drafting
  failedRecently: boolean;  // its latest pack was insufficient or rejected in the last 14 days
  inViva: boolean;          // already one of this viva's questions
  swappedOut: boolean;      // already swapped out of this slot (never swap back)
  askedBefore?: boolean;    // asked in an earlier completed session (left out = not asked)
};

export function swapAllowed(slotSwaps: number, vivaSwaps: number): { ok: true } | { ok: false; why: string } {
  if (slotSwaps >= SWAP_CAP_PER_QUESTION) return { ok: false, why: `This question has already been swapped ${SWAP_CAP_PER_QUESTION} times. Use Replace to choose one yourself, or remove it.` };
  if (vivaSwaps >= SWAP_CAP_PER_VIVA) return { ok: false, why: `This viva has already used its ${SWAP_CAP_PER_VIVA} automatic swaps. Use Replace to choose one yourself, or remove the question.` };
  return { ok: true };
}

const rank = (c: Cand) => (c.approved ? 3 : c.draftOk ? 2 : 1);
// Higher is better. A question not asked before always beats one that was (a viva is for coverage, so ready packs must not make the same few questions come back every time);
// then a ready pack beats a draft, a draft beats a fresh pack-less question; real surveyor questions come before syllabus-built ones.
export const scoreOf = (c: Cand) => (c.askedBefore ? 0 : 10) + rank(c) * 2 + (c.kind === 'supplied' ? 1 : 0);
// The best candidate, or null when the topic has nothing suitable left. An approved pack always makes a question usable, even if an older pack for it failed.
// `rnd` is injectable so tests are deterministic.
export function pickSwap(cands: Cand[], rnd: () => number = Math.random): Cand | null {
  const ok = cands.filter(c => !c.inViva && !c.swappedOut && (c.approved || !c.failedRecently) && (c.kind !== 'supplied' || c.text.length >= 12));
  if (!ok.length) return null;
  const best = Math.max(...ok.map(scoreOf)), top = ok.filter(c => scoreOf(c) === best);
  return top[Math.min(top.length - 1, Math.floor(rnd() * top.length))];
}
