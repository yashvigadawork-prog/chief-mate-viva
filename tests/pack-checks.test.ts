import test from 'node:test';
import assert from 'node:assert/strict';
import { assemblePack, checkPack, quoteInText, keyTerms, norm, type Src } from '../src/lib/pack-rules.ts';

const M1: Src = { id: 'M1', kind: 'material', label: 'Grain code p7', text: 'The allowable heeling moment (AHM) is the maximum permitted heeling moment for the ship at a given displacement and KG. The total heeling moment must not exceed the allowable heeling moment.' };
const M2: Src = { id: 'M2', kind: 'material', label: 'Grain code p9', text: 'Where the angle of heel exceeds 12 degrees, the ship must not proceed to sea. Loading plans must show the grain loading information.' };
const W1: Src = { id: 'W1', kind: 'web', label: 'Web', text: 'Some web page says the stability criteria were revised in 2008 and apply to all ships.' };
const srcs = [M1, M2, W1], qu = { text: 'What is AHM?', topic_code: '14.1.3', topic_title: 'Grain cargoes' };
const it = (text: string, src: string[], quote: string) => ({ text, src, quote });
const goodReply = () => ({
  insufficient: false,
  model_answer: [it('AHM is the maximum permitted heeling moment for the ship.', ['M1'], 'the maximum permitted heeling moment for the ship at a given displacement')],
  essential_points: [
    it('AHM stands for allowable heeling moment.', ['M1'], 'The allowable heeling moment (AHM) is the maximum permitted'),
    it('The total heeling moment must not exceed the AHM.', ['M1'], 'The total heeling moment must not exceed the allowable heeling moment'),
    it('A heel angle over 12 degrees means the ship must not go to sea.', ['M2'], 'Where the angle of heel exceeds 12 degrees, the ship must not proceed to sea'),
  ],
  regulations: [], technical_details: [], common_mistakes: [],
  follow_ups: [{ text: 'What must the total heeling moment not do?', targets: [1] }], marking_guidance: {}, performance_indicators: [],
});
const make = (mut?: (r: any) => void) => { const r = goodReply(); mut?.(r); const p = assemblePack(r, srcs, qu, true); return { p, c: checkPack(p, srcs) }; };

test('a clean pack passes every check', () => { const { c } = make(); assert.deepEqual(c.reasons, []); assert.equal(c.ok, true); assert.equal(c.items, 4); assert.equal(c.verified, 4); });
test('a quote must appear in the source word for word: punctuation and case do not matter, a changed word does', () => {
  assert.ok(quoteInText('THE ALLOWABLE HEELING MOMENT (AHM) is...', M1.text) === true);
  assert.equal(quoteInText('the allowable heeling limit for the ship', M1.text), false);
  assert.equal(quoteInText('too short', 'too short here'), true, 'eight characters of letters is enough');
  assert.equal(quoteInText('abc', 'abc'), false, 'under 8 characters never counts');
});
test('an invented quote is caught and counted', () => {
  const { c } = make(r => { r.essential_points[0].quote = 'AHM is always 4000 tonne metres for every ship'; });
  assert.equal(c.ok, false); assert.match(c.reasons.join(' '), /1 of 4 items have no quote/); assert.equal(c.verified, 3);
});
test('a missing quote counts as unverified', () => { const { c } = make(r => { delete r.essential_points[2].quote; }); assert.match(c.reasons.join(' '), /1 of 4 items have no quote/); });
test('the model is never trusted about its own quote: a quote that exists but only in a source the item does not cite does not count', () => {
  const { c } = make(r => { r.essential_points[0].src = ['M2']; }); // quote is from M1 but the item cites M2
  assert.equal(c.ok, false); assert.match(c.reasons.join(' '), /no quote/);
});
test('a number that is not in the cited source is caught, a number that is there is fine', () => {
  const { c } = make(r => { r.essential_points[2].text = 'A heel angle over 15 degrees means the ship must not go to sea.'; });
  assert.match(c.reasons.join(' '), /1 item contains a number that is not in the source/);
  assert.equal(make().c.reasons.some(x => /number/.test(x)), false);
});
test('an item that relies only on a web result is flagged, but a web source next to a study-material source is allowed', () => {
  const only = make(r => { r.essential_points[1] = it('Stability criteria were revised in 2008.', ['W1'], 'the stability criteria were revised in 2008'); });
  assert.match(only.c.reasons.join(' '), /1 item relies only on a web result/);
  const both = make(r => { r.essential_points[1].src = ['M1', 'W1']; });
  assert.equal(both.c.reasons.some(x => /web result/.test(x)), false);
});
const M3: Src = { id: 'M3', kind: 'material', label: 'Containers p2', text: 'Container lashing uses twist locks and lashing bars on every tier of the stack. Check each twist lock before sailing.' };
test('a point whose cited source never mentions any key word of the question is flagged; a tangential point that shares one word is not', () => {
  const s3 = [...srcs, M3], mk = (mut: (r: any) => void) => { const r = goodReply(); mut(r); const p = assemblePack(r, s3, qu, true); return checkPack(p, s3); };
  const off = mk(r => { r.essential_points[2] = it('Containers are lashed with twist locks.', ['M3'], 'Container lashing uses twist locks and lashing bars'); });
  assert.match(off.reasons.join(' '), /1 essential point cites a source that does not mention the question's key words/);
  assert.equal(make().c.reasons.some(x => /key words/.test(x)), false, 'the heel-angle point shares "heel" with its source, so it passes');
});
test('if no cited source covers at least two key words, the whole pack is flagged as being about something else', () => {
  const s3 = [...srcs, M3];
  const r = goodReply(); r.essential_points = [it('Heel angle limit.', ['M2'], 'Where the angle of heel exceeds 12 degrees'), it('Loading plans.', ['M2'], 'Loading plans must show the grain loading information'), it('Twist locks.', ['M3'], 'Check each twist lock before sailing')];
  const c = checkPack(assemblePack(r, s3, qu, true), s3);
  assert.match(c.reasons.join(' '), /3 essential points cite sources that do not mention the question's key words/);
});
test('fewer than 3 essential points, no model answer, or an insufficient pack are each reported', () => {
  assert.match(make(r => { r.essential_points.pop(); }).c.reasons.join(' '), /Only 2 essential points/);
  assert.match(make(r => { r.model_answer = []; }).c.reasons.join(' '), /no model answer/);
  assert.match(make(r => { r.insufficient = true; }).c.reasons.join(' '), /do not support enough/);
});
test('items without a valid source are removed, and a follow-up still tests the SAME point afterwards (positions are mapped, not reused)', () => {
  const r = goodReply(); r.essential_points.splice(1, 0, it('Unsupported claim.', ['M9'], 'nothing')); // position 1 has no valid source and is dropped
  r.follow_ups = [{ text: 'About the heel angle?', targets: [3] }, { text: 'About the dropped one?', targets: [1] }];
  const p = assemblePack(r, srcs, qu, true);
  assert.deepEqual(p.essential_points.map(x => x.id), ['p1', 'p2', 'p3']);
  assert.deepEqual(p.follow_ups.map(f => f.targets), [['p3']], 'position 3 was the heel-angle point, which is now p3; the follow-up for the dropped point is removed');
  assert.match(p.essential_points[2].text, /heel angle/);
});
test('key terms spell out acronyms and match simple plurals', () => {
  assert.ok(keyTerms('What is AHM?').includes('allowable') && keyTerms('What is AHM?').includes('heel')); // "heeling" is stemmed to "heel"
  assert.deepEqual(keyTerms('Number of hatches'), ['number', 'hatch']); assert.equal(norm('A, b -- C'), 'a b c');
});

test('serious vs minor: web-only and one loosely related point are minor, the rest are serious', () => {
  const web = make(r => { r.essential_points[0] = it('AHM is described on a web page.', ['W1'], 'the stability criteria were revised in 2008'); });
  assert.match(web.c.reasons.join(' '), /web result/); assert.equal(web.c.ok, false); assert.equal(web.c.serious, false);
  assert.equal(make().c.serious, false);
  assert.equal(make(r => { r.insufficient = true; }).c.serious, true);
  assert.equal(make(r => { r.essential_points.pop(); }).c.serious, true, 'under 3 essential points');
  assert.equal(make(r => { r.model_answer = []; }).c.serious, true);
  assert.equal(make(r => { r.essential_points[0].quote = 'AHM is always 4000 tonne metres for every ship'; }).c.serious, true, 'invented quote');
  assert.equal(make(r => { r.essential_points[2].text = 'A heel angle over 15 degrees means the ship must not go to sea.'; }).c.serious, true, 'number not in source');
});
