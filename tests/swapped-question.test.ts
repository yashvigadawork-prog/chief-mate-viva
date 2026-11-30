import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reply } from '../src/lib/marking-prompt.ts';

const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('a planned question the examiner never asked gets no score and no model answer, and the report says why', () => {
  assert.match(reply(['technical']), /asked_planned/);
  const s = src('lib/scoring.ts');
  assert.match(s, /j\.asked_planned === false\) return \{[^\n]*basis: 'insufficient'[^\n]*never asked this planned question[^\n]*guide: null/); // only an explicit false: a missing field marks as before
  assert.match(src('app/(app)/report/[id]/page.tsx'), /my\.find\(\(x: any\) => x\.explanation\)\?\.explanation/);
});
test('the marker also searches the study material with the question\'s own words', () => {
  assert.match(src('lib/scoring.ts'), /for \(const text of \[sq\.text as string,/);
});
