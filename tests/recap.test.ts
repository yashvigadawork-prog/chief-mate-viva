import test from 'node:test';
import assert from 'node:assert/strict';
import { isFreshStart, recap, saidMoveOn, waitingForCandidate, type RLine } from '../src/lib/recap.ts';

const E = (text: string): RLine => ({ role: 'examiner', text }); const C = (text: string): RLine => ({ role: 'candidate', text });
const st = { asked: 3, total: 12, current: { ord: 3, text: 'What is SWL?', topic: 'C1 Lifting', excerpts: [{ source: 'Manual p4', text: 'SWL is the safe working load.' }] } };

test('move-on detection: a statement yes, a question no', () => {
  assert.equal(saidMoveOn("Stop. Let's move on."), true); assert.equal(saidMoveOn('Hm. Next.'), true);
  assert.equal(saidMoveOn('What should we do next?'), false); assert.equal(saidMoveOn('State the criteria for discarding a wire rope.'), false);
});
test('waiting for the candidate only after the examiner asked something', () => {
  assert.equal(waitingForCandidate([C('SWL is...'), E('What about the factor of safety?')]), true);
  assert.equal(waitingForCandidate([C('no idea'), E("That is wrong. Let's move on.")]), false);
  assert.equal(waitingForCandidate([E('Q?'), C('my answer')]), false); assert.equal(waitingForCandidate([]), false);
});
test('a fresh start is only when nothing was said anywhere', () => {
  assert.equal(isFreshStart([], false), true); assert.equal(isFreshStart([], true), false); assert.equal(isFreshStart([E('hi')], false), false);
});
test('recap always says the exam is in progress and never invites a restart', () => {
  const r = recap([E('Question?'), C('answer'), E('Follow-up?')], st);
  assert.match(r, /ALREADY IN PROGRESS/); assert.match(r, /3 of 12/); assert.match(r, /What is SWL\?/); assert.match(r, /safe working load/); assert.match(r, /Say nothing until they speak/);
  assert.doesNotMatch(r, /Ask the first main question/);
});
test('recap tells the examiner to move on when it had said so, and to answer when the candidate just spoke', () => {
  assert.match(recap([C('x'), E("Let's move on.")], st), /Call next_question now/);
  assert.match(recap([E('Q?'), C('x')], st), /Respond to what they said/);
});
test('recap with nothing asked yet starts the first question', () => { assert.match(recap([], { asked: 0, total: 12, current: null }), /Ask the first main question by calling next_question/); });
test('transcript is capped so a long exam cannot blow up the prompt', () => {
  const many = Array.from({ length: 800 }, (_, i) => E(`line ${i} ` + 'x'.repeat(60)));
  assert.ok(recap(many, st).length < 14000 + 1500);
});
