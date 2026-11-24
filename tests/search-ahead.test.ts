import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { citedIds } from '../src/lib/marking-prompt.ts';
import { coversQuestion, needsSearchAhead } from '../src/lib/pack-rules.ts';

const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('the marker\'s page numbers count however they are written (the real bug: "780" as text was thrown away)', () => {
  const sent = new Set([491, 496, 780, 1019, 765, 781]); // the six excerpts sent for the chemical tanker question of 23 Nov
  assert.deepEqual(citedIds(['780'], sent), [780]);               // the real reply
  assert.deepEqual(citedIds([780, '[781]', 'id 491', '780.0'], sent), [780, 781, 491, 780]);
  assert.deepEqual(citedIds(['999', 'none', '', null, 12], sent), []); // pages that were never sent still do not count
  assert.deepEqual(citedIds(undefined, sent), []); assert.deepEqual(citedIds('780', sent), []);
});
test('the marker code uses it and says the real reason when a citation cannot be checked', () => {
  const s = src('lib/scoring.ts');
  assert.match(s, /citedIds\(j\.supporting_excerpt_ids, ids\)/); assert.doesNotMatch(s, /\.filter\(\(i: number\) => ids\.has\(i\)\)/);
  assert.match(s, /did not name any of the study-material excerpts/);
});

test('search ahead: weak or missing material always searches', () => {
  assert.equal(needsSearchAhead('weak', 'What is the meaning of constant in draft survey?', ['draft survey constant']), true);
  assert.equal(needsSearchAhead('none', 'anything about hatch covers', []), true);
});
test('search ahead: strong material that really covers the question does not search; strong but off-topic does', () => {
  const q = 'Explain the timber load line and how it differs from normal load lines';
  assert.equal(needsSearchAhead('strong', q, ['The timber load line allows less freeboard than normal load lines for ships carrying deck timber.']), false);
  assert.equal(needsSearchAhead('strong', q, ['Oil tanker cargo operations: purging and gas freeing of tanks with inert gas.']), true);
  assert.equal(coversQuestion('', []), true); // no key words to check: nothing to flag
});
test('set-up searches ahead, the examiner is given the saved result, and the marker reads the same rows', () => {
  assert.match(src('app/api/sessions/route.ts'), /await searchAhead\(row\.id, 25_000, target\)\.catch/);
  const t = src('app/api/sessions/[id]/tool/route.ts'); assert.match(t, /origin='prep'/); assert.match(t, /web_result/);
  const a = src('lib/search-ahead.ts'); assert.match(a, /'prep'/); assert.match(a, /session_question_id/); assert.match(a, /pickStored/);
  assert.match(src('lib/scoring.ts'), /FROM search_log WHERE session_id=\$1/); // the marker already reads every search saved for the session, by question
});
