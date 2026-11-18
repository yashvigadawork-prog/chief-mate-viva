import test from 'node:test';
import assert from 'node:assert/strict';
import { outcomeOf, summarize, purposeLabel, countsTowardLimit, bucketOf, tasksFor, PURPOSE_ORDER, type Row } from '../src/lib/ai-usage.ts';

const e429 = '{"error":{"code":429,"message":"You exceeded your current quota"}}', e503 = '{"error":{"code":503,"status":"UNAVAILABLE"}}';
const row = (o: Partial<Row>): Row => ({ task: 'exam_score_question', ok: false, ...o });

test('each request lands in exactly one outcome', () => {
  assert.equal(outcomeOf(row({ ok: true })), 'worked');
  assert.equal(outcomeOf(row({ error: e503 })), 'overloaded');
  assert.equal(outcomeOf(row({ error: '{"error":{"code":504,"status":"DEADLINE_EXCEEDED"}}' })), 'overloaded');
  assert.equal(outcomeOf(row({ error: e429, note: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' })), 'daily');
  assert.equal(outcomeOf(row({ error: e429, note: 'GenerateRequestsPerMinutePerProjectPerModel' })), 'minute');
  assert.equal(outcomeOf(row({ error: e429, task: 'voyage_search' })), 'not_allowed');
  assert.equal(outcomeOf(row({ error: e429 })), 'refused');
  assert.equal(outcomeOf(row({ error: '{"error":{"code":400,"message":"API key not valid"}}' })), 'error');
});
test('only a refusal does not count toward the daily limit', () => {
  assert.deepEqual((['worked', 'overloaded', 'error', 'daily', 'minute', 'not_allowed', 'refused'] as const).map(countsTowardLimit), [true, true, true, false, false, false, false]);
  assert.equal(bucketOf('minute'), 'refused');
});
test('research and discovery share one purpose; unknown tasks keep their own name', () => {
  assert.equal(purposeLabel('voyage_research'), purposeLabel('voyage_discover'));
  assert.deepEqual(tasksFor('VOYAGE research and discovery'), ['voyage_research', 'voyage_discover']);
  assert.equal(purposeLabel('something_new'), 'something_new');
  assert.equal(PURPOSE_ORDER[0], 'Marking a question');
});
test('the purpose totals add up to the rows (nothing counted twice, nothing lost), and live voice is kept apart', () => {
  const rows: Row[] = [row({ ok: true, input: 100, output: 20, thinking: 5 }), row({ error: e503 }), row({ error: e429, task: 'voyage_search' }), row({ task: 'hl_pack', error: e503 }), row({ task: 'live_exam', ok: true, input: 700000 }), row({ task: 'x_new', ok: true })];
  const s = summarize(rows);
  assert.equal(s.purposes.reduce((t, p) => t + p.total, 0), rows.length - 1);
  for (const p of s.purposes) assert.equal(p.worked + p.overloaded + p.refused + p.error, p.total);
  const m = s.purposes.find(p => p.label === 'Marking a question')!; assert.deepEqual([m.worked, m.overloaded, m.tokensIn, m.tokensOut], [1, 1, 100, 25]);
  assert.deepEqual(s.live, { sessions: 1, tokensIn: 700000 });
  assert.equal(s.purposes.at(-1)!.label, 'x_new', 'unknown purposes sort last');
});
