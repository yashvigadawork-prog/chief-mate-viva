import test from 'node:test';
import assert from 'node:assert/strict';
import { blockersText, primaryFor, recLabel, startBlockers, timeText } from '../src/lib/viva-ui.ts';

test('every moment of the viva has one clear main button', () => {
  assert.deepEqual(primaryFor('ready', { nextOrd: 3, allAsked: false }), { action: 'question_start', label: 'Ask question 3', extra: { ord: 3 } });
  assert.equal(primaryFor('ready', { nextOrd: null, allAsked: true }), null);
  assert.equal(primaryFor('asking', { nextOrd: 2, allAsked: false })?.action, 'answer_start');
  assert.equal(primaryFor('answering', { nextOrd: 2, allAsked: false })?.action, 'answer_end');
  assert.equal(primaryFor('followup_asking', { nextOrd: 2, allAsked: false })?.action, 'answer_start');
  assert.equal(primaryFor('followup_answering', { nextOrd: 2, allAsked: false })?.action, 'answer_end');
  assert.equal(primaryFor('between', { nextOrd: 4, allAsked: false })?.label, 'Next question');
  assert.equal(primaryFor('between', { nextOrd: null, allAsked: true })?.label, 'Finish the questions');
});
test('no main button outside the question phases (consent, review, done)', () => { for (const p of ['consent', 'review', 'done', 'prepare']) assert.equal(primaryFor(p, { nextOrd: 1, allAsked: false }), null); });
test('the buttons use exactly the actions the server already accepts', () => {
  const server = require_control_actions();
  for (const p of ['ready', 'asking', 'answering', 'between', 'followup_asking', 'followup_answering']) { const b = primaryFor(p, { nextOrd: 1, allAsked: false }); assert.ok(!b || server.includes(b.action), `${p}: ${b?.action}`); }
});
import { readFileSync } from 'node:fs';
function require_control_actions() { const s = readFileSync('src/app/api/hl/[id]/control/route.ts', 'utf8'); return ['question_start', 'answer_start', 'answer_end', 'next'].filter(a => s.includes(`'${a}'`)); }
test('start blockers are listed in words', () => {
  assert.deepEqual(startBlockers({ examiner: true, candidate: true, micOn: true }), []);
  assert.equal(blockersText(startBlockers({ examiner: true, candidate: false, micOn: false })), 'Still needed: the candidate to agree and the microphone.');
  assert.equal(blockersText(startBlockers({ examiner: false, candidate: false, micOn: false })), 'Still needed: the examiner to agree, the candidate to agree and the microphone.');
  assert.equal(blockersText([]), 'Everything is ready.');
});
test('recording and time labels', () => {
  assert.equal(recLabel('on'), 'Recording'); assert.equal(recLabel('off'), 'Not recording'); assert.equal(recLabel('paused'), 'Recording paused');
  assert.equal(timeText(750_000, 25), '12:30 of 25 min'); assert.equal(timeText(5000), '00:05');
});
