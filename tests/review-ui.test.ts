import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewTally } from '../src/lib/review-ui.ts';

test('the tally counts saved questions and the overall step', () => {
  assert.deepEqual(reviewTally([true, false, true], false), { total: 4, done: 2, questionsScored: 2, questionsLeft: 1, overallSaved: false });
  assert.deepEqual(reviewTally([true, true], true), { total: 3, done: 3, questionsScored: 2, questionsLeft: 0, overallSaved: true });
  assert.equal(reviewTally([], false).total, 1);
});
test('the review screen saves with the same calls and payloads as before', () => {
  const s = readFileSync('src/components/human-review.tsx', 'utf8');
  assert.match(s, /kind: 'tier1', ord: q\.ord, \.\.\.sc\[q\.ord\]/); assert.match(s, /kind: 'tier2', scores: t2, comment: t2c/);
  assert.match(s, /\/api\/hl\/\$\{id\}\/complete/); assert.match(s, /method: 'PATCH'/);
});
test('finishing with unscored questions asks first, and needs at least one scored question like the server does', () => {
  const s = readFileSync('src/components/human-review.tsx', 'utf8');
  assert.match(s, /window\.confirm\(`\$\{unscored\} question/); assert.match(s, /tally\.questionsScored === 0/);
  assert.match(readFileSync('src/app/api/hl/[id]/complete/route.ts', 'utf8'), /Score at least one question before completing/);
});
