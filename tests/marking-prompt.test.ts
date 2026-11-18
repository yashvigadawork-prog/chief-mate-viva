import test from 'node:test';
import assert from 'node:assert/strict';
import { groupPrompt, singlePrompt, type Block } from '../src/lib/marking-prompt.ts';

const b = (id: string): Block => ({ id, topic: '4.1 Cargo', question: `Question ${id}?`, quality: 'strong', excerpts: `[1] (doc p1) text for ${id}`, web: 'none', convo: `EXAMINER: Question ${id}?\nCANDIDATE: answer for ${id}` });
const keys = ['technical', 'judgement', 'safety'];

test('a single-question prompt keeps the order: block, rubric, rules, reply format', () => {
  const p = singlePrompt(b('q1'), 'RUBRIC', 'RULES', keys);
  assert.ok(p.startsWith('You are marking one question of a Chief Mate Function 2 oral exam.\nTOPIC 4.1 Cargo'));
  assert.ok(p.indexOf('CANDIDATE: answer for q1') < p.indexOf('RUBRIC') && p.indexOf('RUBRIC') < p.indexOf('RULES') && p.indexOf('RULES') < p.indexOf('Reply with ONLY JSON'));
});
test('a group prompt keeps every question separate and asks for one reply entry per id', () => {
  const p = groupPrompt([b('q1'), b('q2'), b('q3')], 'RUBRIC', 'RULES', keys);
  for (const id of ['q1', 'q2', 'q3']) { assert.ok(p.includes(`===== QUESTION ${id} =====`)); assert.ok(p.includes(`"${id}":{"basis"`)); }
  assert.ok(p.indexOf('answer for q1') < p.indexOf('===== QUESTION q2'), 'q1 conversation stays inside q1');
  assert.equal(p.split('RUBRIC').length - 1, 1, 'rubric and rules appear once, not per question');
  assert.match(p, /never let one answer affect another/);
});
