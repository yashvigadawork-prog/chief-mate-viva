import test from 'node:test';
import assert from 'node:assert/strict';
import { pickSwap, scoreOf, swapAllowed, SWAP_CAP_PER_QUESTION, SWAP_CAP_PER_VIVA, type Cand } from '../src/lib/swap.ts';

const c = (id: number, o: Partial<Cand> = {}): Cand => ({ id, text: `A reasonable question number ${id}`, kind: 'supplied', approved: false, draftOk: false, failedRecently: false, inViva: false, swappedOut: false, ...o });
const first = () => 0;

test('a question already in the viva, already swapped out of this slot, or that failed recently is never chosen', () => {
  assert.equal(pickSwap([c(1, { inViva: true }), c(2, { swappedOut: true }), c(3, { failedRecently: true })], first), null);
});
test('an approved pack beats a draft, and a draft beats a fresh question', () => {
  assert.equal(pickSwap([c(1), c(2, { draftOk: true }), c(3, { approved: true })], first)!.id, 3);
  assert.equal(pickSwap([c(1), c(2, { draftOk: true })], first)!.id, 2);
});
test('an approved pack makes a question usable even if an older pack for it failed', () => {
  assert.equal(pickSwap([c(1, { approved: true, failedRecently: true })], first)!.id, 1);
});
test('real surveyor questions come before syllabus-built ones of the same readiness', () => {
  assert.equal(pickSwap([c(1, { kind: 'syllabus' }), c(2, { kind: 'supplied' })], first)!.id, 2);
});
test('very short supplied questions are skipped (the same rule the viva planner uses)', () => {
  assert.equal(pickSwap([c(1, { text: 'IGC code' })], first), null); assert.equal(pickSwap([c(1, { text: 'IGC code', kind: 'syllabus' })], first)!.id, 1);
});
test('an empty topic gives null, not an error or a loop', () => assert.equal(pickSwap([], first), null));
test('ties are broken by the random function, and the last index is safe', () => {
  const t = [c(1), c(2), c(3)]; assert.equal(pickSwap(t, () => 0)!.id, 1); assert.equal(pickSwap(t, () => 0.999)!.id, 3); assert.equal(pickSwap(t, () => 1)!.id, 3);
});
test('the caps stop swapping, with a message that tells the owner what to do', () => {
  assert.deepEqual(swapAllowed(0, 0), { ok: true }); assert.deepEqual(swapAllowed(SWAP_CAP_PER_QUESTION - 1, SWAP_CAP_PER_VIVA - 1), { ok: true });
  const a = swapAllowed(SWAP_CAP_PER_QUESTION, 0); assert.ok(!a.ok && /Replace/.test(a.why));
  const b = swapAllowed(0, SWAP_CAP_PER_VIVA); assert.ok(!b.ok && /automatic swaps/.test(b.why));
});

test('a question not asked before beats an asked-before one even when the asked-before one already has an approved pack', () => {
  assert.equal(pickSwap([c(1, { approved: true, askedBefore: true }), c(2)], first)!.id, 2);
  assert.equal(pickSwap([c(1, { approved: true, askedBefore: true })], first)!.id, 1, 'but if nothing fresh is left, the ready one is still usable');
});
test('among questions not asked before, a ready pack still beats a draft and a draft beats none', () => {
  assert.equal(pickSwap([c(1), c(2, { draftOk: true }), c(3, { approved: true })], first)!.id, 3);
  assert.ok(scoreOf(c(1, { askedBefore: false })) > scoreOf(c(1, { approved: true, askedBefore: true })));
  assert.equal(scoreOf(c(1)), scoreOf(c(1, { askedBefore: false })), 'left out means not asked');
});
