import test from 'node:test';
import assert from 'node:assert/strict';
import { expandAcronyms, GLOSSARY_SIZE } from '../src/lib/glossary.ts';
import { shouldRetryWithWeb } from '../src/lib/pack-rules.ts';

test('an acronym is expanded after the question, and the question itself is kept', () => {
  const r = expandAcronyms('What is AHM?'); assert.equal(r.text, 'What is AHM? allowable heeling moment'); assert.deepEqual(r.added, ['AHM']);
});
test('title-case and lower-case spellings of long acronyms are expanded too (the bank has "Ahm, Vhm")', () => {
  const r = expandAcronyms('Ahm, Vhm and csm'); assert.deepEqual(r.added, ['AHM', 'VHM', 'CSM']); assert.match(r.text, /allowable heeling moment volumetric heeling moment cargo securing manual$/);
});
test('short or common-looking ones are expanded only in capitals', () => {
  assert.deepEqual(expandAcronyms('the cow and the doc').added, []); assert.deepEqual(expandAcronyms('COW and SF and BL').added, ['COW', 'SF', 'BL']);
});
test('each acronym is expanded once, and text without acronyms is unchanged', () => {
  assert.deepEqual(expandAcronyms('AHM, ahm, AHM').added, ['AHM']); const t = 'How will you load grain cargo?'; assert.deepEqual(expandAcronyms(t), { text: t, added: [] });
});
test('words that only look like acronyms are not touched', () => { assert.deepEqual(expandAcronyms('Which ships carry LNG or SOLAS cargo').added, ['LNG']); assert.ok(GLOSSARY_SIZE > 25); });
test('an insufficient pack is retried with the web only if no web result was used', () => {
  assert.equal(shouldRetryWithWeb({ insufficient: true }, [{ id: 'M1', kind: 'material' }]), true);
  assert.equal(shouldRetryWithWeb({ insufficient: true }, [{ id: 'M1', kind: 'material' }, { id: 'W1', kind: 'web' }]), false);
  assert.equal(shouldRetryWithWeb({ insufficient: false }, [{ id: 'M1', kind: 'material' }]), false);
});
