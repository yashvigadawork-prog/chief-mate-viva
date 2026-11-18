import test from 'node:test';
import assert from 'node:assert/strict';
import { packPrompt } from '../src/lib/pack-prompt.ts';
import { assemblePack, type Src } from '../src/lib/pack-rules.ts';

// The prompt exactly as it was before Step 4 (copied from the committed version), so "quotes off" can be proven identical.
const oldPrompt = (qu: any, srcs: any[]) => {
  const notes = (qu.notes as string[]).length ? `\nUNVERIFIED notes written by past candidates (never a source for facts, only hints for follow-ups):\n- ${(qu.notes as string[]).join('\n- ')}` : '';
  return `You are preparing a PRIVATE reference pack so a non-expert friend can examine a Chief Mate (Function 2, cargo handling and stowage) oral candidate.
QUESTION (exact wording): ${qu.text}
SYLLABUS TOPIC: ${qu.topic_code} ${qu.topic_title}

SOURCES (the ONLY allowed basis for facts):
${srcs.map(s => `[${s.id}] ${s.label}\n${s.text}`).join('\n\n') || '(none)'}${notes}

Rules: use ONLY the sources above for every fact. Cite source ids in "src" for every item. Do not use your own memory for technical facts, numbers, regulation or code references. If the sources do not support something, leave it out; if they support almost nothing, set "insufficient": true and return few or no items. Write plainly so a non-expert can follow. Follow-ups must test a specific essential point (list its index in "targets", 0-based).
Reply with ONLY JSON:
{"insufficient":false,"model_answer":[{"text":"...","src":["M1"]}],"essential_points":[{"text":"...","src":["M1"]}],"regulations":[{"text":"regulation/code/convention and what it requires","src":["M2"]}],"technical_details":[{"text":"...","src":["M1"]}],"common_mistakes":[{"text":"...","src":["M1"]}],"follow_ups":[{"text":"...","targets":[0]}],"marking_guidance":{"technical":"what earns each score for technical accuracy and code citing","judgement":"what earns each score for practical judgement","safety":"what earns each score for safety and risk recognition"},"performance_indicators":["..."]}`;
};
const qu = { text: 'What is AHM?', topic_code: '14.1.3', topic_title: 'Grain cargoes', notes: ['one candidate note'] };
const srcs = [{ id: 'M1', label: 'Grain code p7', text: 'The allowable heeling moment is the limit.' }, { id: 'W1', label: 'Web', text: 'Some web text.' }];

test('with quotes OFF (the default) the pack prompt is character-for-character the previous prompt', () => {
  assert.equal(packPrompt(qu, srcs), oldPrompt(qu, srcs)); assert.equal(packPrompt(qu, srcs, false), oldPrompt(qu, srcs));
  assert.equal(packPrompt({ ...qu, notes: [] }, []), oldPrompt({ ...qu, notes: [] }, []), 'also with no notes and no sources');
});
test('with quotes ON the prompt adds the quote request and the quote field, and nothing else changes', () => {
  const on = packPrompt(qu, srcs, true), off = packPrompt(qu, srcs, false);
  assert.match(on, /For every item also give "quote"/); assert.match(on, /"quote":"exact words from M1"/); assert.doesNotMatch(off, /quote/);
  const stripped = on.replace(/ For every item also give "quote":[^.]*\./, '').replace(/,"quote":"exact words from M\d"/g, '');
  assert.equal(stripped, off, 'removing the quote additions gives back the previous prompt exactly');
});
test('with quotes OFF a pack has the same item shape as before (no quote fields); with quotes ON it has them', () => {
  const S: Src[] = [{ id: 'M1', kind: 'material', label: 'x', text: 'The allowable heeling moment is the limit for the ship.' }];
  const j = { essential_points: [{ text: 'AHM is the limit.', src: ['M1'], quote: 'The allowable heeling moment is the limit' }, { text: 'Second.', src: ['M1'] }], model_answer: [{ text: 'a', src: ['M1'] }] };
  const off = assemblePack(j, S, qu), on = assemblePack(j, S, qu, true);
  assert.deepEqual(Object.keys(off.essential_points[0]).sort(), ['id', 'src', 'text']);
  assert.deepEqual(Object.keys(on.essential_points[0]).sort(), ['id', 'quote', 'quote_ok', 'src', 'text']);
  assert.equal(on.essential_points[0].quote_ok, true); assert.equal(on.essential_points[1].quote_ok, false);
});
