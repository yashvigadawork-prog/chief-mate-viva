import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bareMoveOn, leakedCall, stripLeak } from '../src/lib/leak.ts';

// Real examiner lines saved from the vivas of 18 and 23 Nov 2026, where the command was written out as text and never ran.
const REAL = [
  'Sit down. Let us begin. \n<tools>\n<call:next_question/>\n</tools>"',
  'Next. What are the IMDG Code segregation requirements for transporting Class 1 explosives on a container ship?\n<tools>\n<call:next_question/',
  '<tools>\n<call:next_question/>\n</tools>\nNext. Explain the procedures for loading heavy lift cargo on deck',
  'Hm. Next.  <function_calls> <function_callname="next_question"/> </function_calls>',
  'That is not sufficient. We have reached the end of the examination.<call:end_exam/>',
];

test('every real leaked line is recognised', () => {
  assert.deepEqual(REAL.map(leakedCall), ['next_question', 'next_question', 'next_question', 'next_question', 'end_exam']);
});
test('normal examiner speech is never flagged', () => {
  for (const t of ['Next. What is the permeability requirement for sawn wood cargo?', 'Hm. Next.', 'You said next_question is wrong?', 'Say that again.'])
    assert.equal(leakedCall(t), null);
});
test('the written-out command is removed and the spoken words stay', () => {
  assert.equal(stripLeak(REAL[0]), 'Sit down. Let us begin. "'); // the stray quote after the tag is the model's own text and stays
  assert.equal(stripLeak(REAL[1]), 'Next. What are the IMDG Code segregation requirements for transporting Class 1 explosives on a container ship?');
  assert.equal(stripLeak(REAL[2]), 'Next. Explain the procedures for loading heavy lift cargo on deck');
  assert.equal(stripLeak(REAL[3]), 'Hm. Next.');
  assert.equal(stripLeak(REAL[4]), 'That is not sufficient. We have reached the end of the examination.');
  for (const r of REAL) assert.doesNotMatch(stripLeak(r), /<|call:|function_call/);
});
test('a command still being typed is hidden from the screen as it arrives', () => {
  for (const part of ['Next. <tools', 'Next. <tools>\n<call:next_qu', 'Next. <function_calls> <function_callname="next']) assert.equal(stripLeak(part), 'Next.');
});
test('24 Nov: pages of literal \\n, "(No response required)" and a narrated call are removed', () => {
  const raw = 'Sit down. Let us begin. ' + '\\n '.repeat(60) + '(No response required) ' + '\\n '.repeat(30) + '* **`next_question` call for Question 1 starts.*';
  assert.equal(stripLeak(raw), 'Sit down. Let us begin.');
  assert.equal(stripLeak('Next. What are ECA and SECA?'), 'Next. What are ECA and SECA?');
});
test('only a bare "Next." counts as stopping without a question', () => {
  assert.equal(bareMoveOn('Next.'), true); assert.equal(bareMoveOn('Hm. Next.'), true); assert.equal(bareMoveOn('Next. <call:next_question/>'), true);
  assert.equal(bareMoveOn('Next. Explain the procedure for securing timber deck cargo according to the CSS Code.'), false); // a real question, even without a question mark
  assert.equal(bareMoveOn('What should we do next?'), false);
});
test('the live client uses these helpers: runs a leaked command once, cleans the transcript, and feeds the next question on a bare "Next."', () => {
  const s = readFileSync(new URL('../src/lib/live-client.ts', import.meta.url), 'utf8');
  assert.match(s, /leakedCall\(this\.curRaw\)/); assert.match(s, /stripLeak\(this\.curRaw\)/); assert.match(s, /bareMoveOn\(last\.text\)/);
  assert.match(s, /!this\.leakDone/); assert.match(s, /this\.lastRealNext < 4000/); // once per turn, and never on top of a real call
});
