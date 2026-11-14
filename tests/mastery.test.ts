import test from 'node:test';
import assert from 'node:assert/strict';
import { applyScore, decay, fresh, techMean } from '../src/lib/mastery.ts';
const cfg = { qualifyingScore: 4, strongStreak: 3, decaySessions: 10 };
const run = (scores: number[]) => scores.reduce((m, s, i) => applyScore(m, s, i + 1, cfg), fresh());

test('equal-weight mean', () => assert.equal(techMean([5, 4, 3]), 4));
test('never tested', () => assert.equal(fresh().status, 'Not yet tested'));
test('one bad score is Weak', () => assert.equal(run([3]).status, 'Weak'));
test('3.9 does not qualify, 4.0 does', () => { assert.equal(run([3.9]).status, 'Weak'); assert.equal(run([4]).status, 'Improving'); });
test('one or two good in a row is Improving', () => { assert.equal(run([4]).status, 'Improving'); assert.equal(run([4, 5]).status, 'Improving'); });
test('three in a row is Strong', () => assert.equal(run([4, 5, 4]).status, 'Strong'));
test('alternating good and bad never reaches Strong', () => assert.equal(run([4, 2, 4, 2, 4]).status, 'Improving'));
test('bad score resets the streak', () => { const m = run([4, 4, 2]); assert.equal(m.streak, 0); assert.equal(m.status, 'Improving'); });
test('Weak stays Weak without two in a row', () => assert.equal(run([2, 3, 2]).status, 'Weak'));
test('Strong drops after a bad score but is not Weak', () => assert.equal(run([4, 4, 4, 2]).status, 'Improving'));
test('decay after 10 sessions only', () => {
  const m = run([4, 4, 4]); // last asked in session 3
  assert.equal(decay(m, 12, cfg), null);
  const d = decay(m, 13, cfg)!;
  assert.equal(d.status, 'Improving'); assert.equal(d.streak, 0);
});
test('decay ignores non-Strong topics', () => assert.equal(decay(run([4]), 99, cfg), null));
