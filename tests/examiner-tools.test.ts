import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, systemInstruction } from '../src/lib/examiner.ts';

const names = TOOLS[0].functionDeclarations.map((f: any) => f.name);
const text = systemInstruction({ tactics: 'tactics here' }, 12, 30);

test('the examiner has one way to get a question: next_question, with only the optional candidate_does_not_know flag', () => {
  assert.ok(names.includes('next_question')); assert.ok(!names.includes('start_question'));
  const f: any = TOOLS[0].functionDeclarations.find((x: any) => x.name === 'next_question'); assert.deepEqual(Object.keys(f.parameters.properties), ['candidate_does_not_know']); assert.equal(f.parameters.required, undefined);
});
test('the instructions never mention the old function and forbid saying Next without calling it', () => {
  assert.ok(!/start_question/.test(text)); assert.match(text, /LEAVING A QUESTION/); assert.match(text, /NEVER say "Next", "move on"/); assert.match(text, /never count questions yourself/);
});
