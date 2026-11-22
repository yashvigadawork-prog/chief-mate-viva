import test from 'node:test';
import assert from 'node:assert/strict';
import { planRound, slotState, progressText, type Slot } from '../src/lib/setup-plan.ts';
import { SWAP_CAP_PER_QUESTION, SWAP_CAP_PER_VIVA } from '../src/lib/swap.ts';

const s = (ord: number, o: Partial<Slot> = {}): Slot => ({ ord, question_id: ord * 10, pack_status: null, pack_insufficient: null, swap_count: 0, ...o });
const none = new Set<number>();

test('each slot is in exactly one state', () => {
  assert.equal(slotState(s(1, { pack_status: 'approved', pack_insufficient: false }), none), 'ready');
  assert.equal(slotState(s(1, { pack_status: 'draft', pack_insufficient: false }), none), 'ready');
  assert.equal(slotState(s(1, { pack_status: 'draft', pack_insufficient: true }), none), 'needs_swap');
  assert.equal(slotState(s(1, { pack_status: 'rejected', pack_insufficient: false }), none), 'needs_swap');
  assert.equal(slotState(s(1), none), 'needs_draft');
  assert.equal(slotState(s(1), new Set([10])), 'stuck', 'a question the run gave up on is stuck, whatever its pack says');
});
test('an approved pack counts as ready even if an old draft for it was insufficient', () => assert.equal(slotState(s(1, { pack_status: 'approved', pack_insufficient: true }), none), 'ready'));
test('swaps come first, drafts are limited to the width, ready slots are left alone', () => {
  const r = planRound([s(1, { pack_status: 'approved', pack_insufficient: false }), s(2, { pack_status: 'draft', pack_insufficient: true }), s(3), s(4), s(5)], { width: 2, gaveUp: none });
  assert.deepEqual(r, { ready: [1], swap: [2], draft: [3, 4], stuck: [], done: false });
});
test('width never drops below one, so a round always makes progress', () => assert.deepEqual(planRound([s(1), s(2)], { width: 0, gaveUp: none }).draft, [1]));
test('when nothing is left to swap or draft the run is done, even with stuck slots', () => {
  const r = planRound([s(1, { pack_status: 'approved', pack_insufficient: false }), s(2)], { width: 2, gaveUp: new Set([20]) });
  assert.equal(r.done, true); assert.deepEqual(r.stuck.map(x => x.ord), [2]);
});
test('the swap caps turn a slot into stuck with the reason, instead of looping', () => {
  const r = planRound([s(1, { pack_status: 'draft', pack_insufficient: true, swap_count: SWAP_CAP_PER_QUESTION })], { width: 2, gaveUp: none });
  assert.deepEqual(r.swap, []); assert.equal(r.done, true); assert.match(r.stuck[0].why, /already been swapped/);
});
test('the whole-viva cap counts swaps already used, and swaps planned in this same round', () => {
  const ready = (ord: number) => s(ord, { swap_count: 1, pack_status: 'approved', pack_insufficient: false }), bad = (ord: number) => s(ord, { swap_count: 1, pack_status: 'draft', pack_insufficient: true });
  const slots = [ready(1), ready(2), ready(3), bad(4), bad(5)];
  assert.equal(slots.reduce((t, x) => t + x.swap_count, 0), SWAP_CAP_PER_VIVA - 1); // exactly one swap left for the whole viva
  const r = planRound(slots, { width: 2, gaveUp: none });
  assert.deepEqual(r.swap, [4], 'the first bad slot gets the last swap');
  assert.deepEqual(r.stuck.map(x => x.ord), [5]); assert.match(r.stuck[0].why, /automatic swaps/);
});
test('the per-question cap and the whole-viva cap give different, accurate reasons', () => {
  const r = planRound([s(1, { swap_count: SWAP_CAP_PER_QUESTION, pack_status: 'draft', pack_insufficient: true })], { width: 1, gaveUp: none });
  assert.match(r.stuck[0].why, /already been swapped/); assert.doesNotMatch(r.stuck[0].why, /automatic swaps/);
});
test('progress text counts ready slots', () => assert.equal(progressText([s(1, { pack_status: 'approved', pack_insufficient: false }), s(2), s(3)], none), '1 of 3 questions ready'));
test('a run always terminates: each round either does work or is done', () => {
  // simulate: every draft comes back insufficient and every swap lands on another needs-draft question
  let slots = [s(1), s(2), s(3)]; let rounds = 0, gave = new Set<number>();
  for (; rounds < 100; rounds++) {
    const r = planRound(slots, { width: 2, gaveUp: gave }); if (r.done) break;
    slots = slots.map(x => r.draft.includes(x.ord) ? { ...x, pack_status: 'draft', pack_insufficient: true } : r.swap.includes(x.ord) ? { ...x, pack_status: null, pack_insufficient: null, swap_count: x.swap_count + 1, question_id: x.question_id + 1 } : x);
  }
  assert.ok(rounds < 100, `ended after ${rounds} rounds`);
});

test('a draft with a serious flag is swapped out, not left for you to check', () => {
  assert.equal(slotState(s(1, { pack_status: 'draft', pack_insufficient: false, pack_serious: true }), none), 'needs_swap');
  assert.equal(slotState(s(1, { pack_status: 'draft', pack_insufficient: false, pack_serious: false }), none), 'ready');
});
