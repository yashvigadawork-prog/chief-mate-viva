import test from 'node:test';
import assert from 'node:assert/strict';
import { similarity, pickStored, words, type Stored } from '../src/lib/search-store.ts';

const NOW = Date.parse('2026-11-18T00:00:00Z'), day = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const row = (query: string, o: Partial<Stored> = {}): Stored => ({ query, result: 'answer text', provider: 'tavily', ts: day(5), ...o });

test('the same words in another order are the same query', () => assert.equal(similarity('SOLAS chapter VI grain loading requirements bulk cargo', 'bulk cargo grain loading requirements SOLAS chapter VI'), 1));
test('one changed word in a short query is not a match (Annex II against Annex III)', () => assert.ok(similarity('MARPOL Annex II noxious liquid substances categories', 'MARPOL Annex III noxious liquid substances categories') < 0.8));
test('digits count as words, and filler words do not', () => { assert.deepEqual(words('What is the IMSBC code for bauxite 6'), ['imsbc', 'code', 'bauxite', '6']); assert.ok(similarity('MARPOL Annex 1 oil discharge limits', 'MARPOL Annex 6 oil discharge limits') < 0.8); });
test('queries with fewer than 3 meaningful words never match', () => assert.equal(similarity('bauxite liquefaction', 'bauxite liquefaction'), 0));
test('an unrelated earlier query is not reused', () => assert.equal(pickStored('IMSBC code nickel ore moisture limit transportable', [row('ballast water exchange D1 standard 200 nautical miles')], NOW), null));
test('a very similar earlier answer is found, with its similarity', () => {
  const hit = pickStored('IMSBC nickel ore moisture limit transportable', [row('nickel ore transportable moisture limit IMSBC code')], NOW);
  assert.ok(hit && hit.similarity >= 0.8 && hit.result === 'answer text');
});
test('answers older than 90 days, empty answers, and already-reused answers are skipped', () => {
  const q = 'nickel ore transportable moisture limit IMSBC code';
  assert.equal(pickStored(q, [row(q, { ts: day(91) })], NOW), null);
  assert.equal(pickStored(q, [row(q, { result: null })], NOW), null);
  assert.equal(pickStored(q, [row(q, { provider: 'tavily (stored 12 Oct)' })], NOW), null);
  assert.ok(pickStored(q, [row(q, { ts: day(89) })], NOW));
});
test('the closest answer wins, and the newest when equally close', () => {
  const q = 'nickel ore transportable moisture limit IMSBC code';
  const a = row(q, { ts: day(30), result: 'old' }), b = row(q, { ts: day(2), result: 'new' }), c = row('nickel ore transportable moisture limit IMSBC code section', { ts: day(1), result: 'close but not exact' });
  assert.equal(pickStored(q, [a, b, c], NOW)!.result, 'new');
});
