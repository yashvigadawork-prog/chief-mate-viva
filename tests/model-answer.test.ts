import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guideOf, reply } from '../src/lib/marking-prompt.ts';

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the marker is asked for a model answer, ticked essential points and references, in the same request as the marks', () => {
  const r = reply(['technical']);
  for (const k of ['model_answer', 'essential_points', 'shown', 'references']) assert.match(r, new RegExp(k));
});
test('it is saved with the question, only for review, and the review page shows it collapsed', () => {
  assert.match(src('db/schema.sql'), /session_questions ADD COLUMN IF NOT EXISTS guide jsonb/);
  const s = src('src/lib/scoring.ts'); assert.match(s, /guide=\$9/); assert.match(s, /guide: guideOf\(j, p\.answer\)/);
  const p = src('src/app/(app)/report/[id]/page.tsx'); assert.match(p, /sq\.guide &&/); assert.doesNotMatch(p, /<details className="mt-4 rounded-lg border">\s*<summary[^>]*>Model answer[\s\S]{0,40}open/);
  assert.doesNotMatch(src('src/lib/examiner.ts'), /model_answer/); // the examiner never sees it
});

test('a point only counts as shown when the marker\'s quote is really in the candidate\'s answer', () => {
  const said = 'I would carry out a prewash and discharge the residues to a reception facility ashore.';
  const g = guideOf({ model_answer: 'Prewash is mandatory.', essential_points: [
    { text: 'Prewash required', shown: true, evidence: 'carry out a prewash and discharge the residues' },
    { text: 'Surveyor sample at 0.1%', shown: true, evidence: 'the surveyor samples the effluent' },  // invented quote
    { text: 'Written confirmation of facility', shown: true },                                           // no quote at all
    { text: 'Tank must be empty', shown: false }], references: ['MARPOL Annex II'] }, said)!;
  assert.deepEqual(g.essential_points.map(p => p.shown), [true, false, false, false]);
  assert.equal(g.essential_points[0].evidence, 'carry out a prewash and discharge the residues');
  assert.equal(guideOf({ model_answer: 'x', basis: 'insufficient' }, said), null);
  assert.equal(guideOf({ model_answer: '  ' }, said), null);
});
