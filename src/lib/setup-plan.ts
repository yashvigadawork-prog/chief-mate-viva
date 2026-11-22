// "Make me a viva": decides, round by round, what to swap and what to draft. Pure (no database, no network) so every rule and the stopping conditions can be tested.
// The page runs the rounds; this only answers "what next?".
import { swapAllowed } from './swap.ts';

export type Slot = { ord: number; question_id: number; pack_status: string | null; pack_insufficient: boolean | null; pack_serious?: boolean | null; swap_count: number };
export type SlotState = 'ready' | 'needs_swap' | 'needs_draft' | 'stuck';

// ready: a pack exists and is not insufficient (approved, or a draft waiting for your review). needs_swap: the pack came back insufficient or was rejected.
// needs_draft: no pack yet. stuck: this run already gave up on the question (it could not be drafted or swapped), so it is never retried in a loop.
export function slotState(s: Slot, gaveUp: Set<number>): SlotState {
  if (gaveUp.has(s.question_id)) return 'stuck';
  if (s.pack_status === 'approved' || (s.pack_status === 'draft' && s.pack_insufficient === false && s.pack_serious !== true)) return 'ready';
  if (s.pack_status === 'rejected' || (s.pack_status === 'draft' && (s.pack_insufficient === true || s.pack_serious === true))) return 'needs_swap';
  return 'needs_draft';
}

export type Round = { ready: number[]; swap: number[]; draft: number[]; stuck: { ord: number; why: string }[]; done: boolean };
// `width` = how many packs may be drafted at once this round (2 while Google is healthy, 1 after it has said it is busy).
export function planRound(slots: Slot[], opts: { width: number; gaveUp: Set<number> }): Round {
  const out: Round = { ready: [], swap: [], draft: [], stuck: [], done: false };
  let vivaSwaps = slots.reduce((t, s) => t + s.swap_count, 0), needDraft = 0;
  for (const s of slots) {
    const st = slotState(s, opts.gaveUp);
    if (st === 'ready') out.ready.push(s.ord);
    else if (st === 'stuck') out.stuck.push({ ord: s.ord, why: 'This question could not be prepared. Use Replace to choose one yourself, or remove it.' });
    else if (st === 'needs_swap') {
      const ok = swapAllowed(s.swap_count, vivaSwaps);
      if (ok.ok) { out.swap.push(s.ord); vivaSwaps++; } else out.stuck.push({ ord: s.ord, why: ok.why });
    } else { needDraft++; if (out.draft.length < Math.max(1, opts.width)) out.draft.push(s.ord); }
  }
  out.done = out.swap.length === 0 && needDraft === 0; // nothing left to swap or draft: everything is ready or stuck
  return out;
}

export const progressText = (slots: Slot[], gaveUp: Set<number>) => {
  const ready = slots.filter(s => slotState(s, gaveUp) === 'ready').length;
  return `${ready} of ${slots.length} questions ready`;
};
