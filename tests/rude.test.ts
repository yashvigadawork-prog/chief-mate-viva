import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, RUDE, pickRude } from '../src/lib/rude.ts';

const all = Object.values(RUDE).flat();
test('every rude line is about the answer: no swearing and nothing about the person', () => {
  assert.ok(all.length >= 20);
  for (const l of all) assert.doesNotMatch(l, /\b(stupid|idiot|dumb|fool|useless|pathetic|damn|hell|shit|fuck|bastard|your (family|mother|father|accent|looks|background))\b|people die/i, l);
});
test('the pick fits the answer type, never repeats within an exam, and avoids recent exams until it has no choice', () => {
  const g = RUDE.vague;
  assert.ok(g.includes(pickRude('vague', [], [])));
  const now = g.slice(0, 4); assert.equal(pickRude('vague', now, []), g[4]);                  // only one unused line left in this exam
  assert.equal(pickRude('vague', [g[0]], g.slice(1, 4)), g[4]);                              // prefers one not used in recent vivas
  assert.ok(g.includes(pickRude('vague', [g[0]], g)));                                       // all recent: still avoids this exam's line
  assert.ok(g.includes(pickRude('vague', g, g)));                                            // group used up: reuses one rather than failing
  assert.ok(Object.values(RUDE).flat().includes(pickRude('nonsense', [], [])));              // unknown type: any group
  assert.equal(new Set(Array.from({ length: 200 }, () => pickRude('wrong', [], []))).size, RUDE.wrong.length); // random, not a fixed order
  assert.deepEqual(KINDS.sort(), ['blank', 'partial', 'rambling', 'vague', 'wrong']);
});
test('tone_check hands over one saved line when rude, and the examiner is told to open with it', () => {
  const r = readFileSync(new URL('../src/app/api/sessions/[id]/tool/route.ts', import.meta.url), 'utf8'); assert.match(r, /pickRude\(args\.answer_type, s\.rude_used/);
  assert.match(r, /rude_used = rude_used/); assert.match(readFileSync(new URL('../src/lib/examiner.ts', import.meta.url), 'utf8'), /answer_type/);
});

test('the prompt tells the examiner to call tone_check first, open with its line, and gives a fallback; every call is logged', () => {
  const e = readFileSync(new URL('../src/lib/examiner.ts', import.meta.url), 'utf8');
  assert.match(e, /call tone_check first/); assert.match(e, /If tone_check gave you no line/);
  const r = readFileSync(new URL('../src/app/api/sessions/[id]/tool/route.ts', import.meta.url), 'utf8');
  assert.match(r, /tone_log = tone_log/); assert.match(r, /await log\(null\)/); assert.match(r, /await log\(line\)/);
});
