import test from 'node:test';
import assert from 'node:assert/strict';
import { lanesFor, pauseKey, explain, isBusy, isQuota, retryDelayMs, backoffMs, nextPacificMidnight, lastPacificMidnight } from '../src/lib/ai-errors.ts';

const busy = '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}';
const quota = '{"error":{"code":429,"message":"You exceeded your current quota, please check your plan","status":"RESOURCE_EXHAUSTED"}}';

test('503 is busy, 429 is quota, not each other', () => { assert.ok(isBusy(busy)); assert.ok(!isQuota(busy)); assert.ok(isQuota(quota)); assert.ok(!isBusy(quota)); });
test('all keys busy gives the overload message, not raw JSON', () => { const m = explain([busy, busy, busy]); assert.match(m, /overloaded/); assert.doesNotMatch(m, /\{"error"/); });
const day = '{"error":{"code":429,"message":"You exceeded your current quota","details":[{"violations":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}]}}';
const minute = '{"error":{"code":429,"message":"You exceeded your current quota","details":[{"violations":[{"quotaId":"GenerateRequestsPerMinutePerProjectPerModel-FreeTier"}]}]}}';
test('daily quota says daily, per-minute quota says per-minute', () => { assert.match(explain([day, day]), /daily limit is used up/); assert.match(explain([minute, minute]), /per-minute/); assert.doesNotMatch(explain([minute, minute]), /daily limit is used up/); });
test('quota with no named type does not claim it is daily', () => { const m = explain([quota, quota]); assert.match(m, /did not say/); assert.doesNotMatch(m, /is used up/); });
test('busy plus quota is explained in plain words', () => { const m = explain([quota, busy, busy]); assert.match(m, /overloaded/); assert.match(m, /one key also got a limit error/); assert.doesNotMatch(m, /\{"error"/); });
test('an unknown error keeps the technical detail so it can be diagnosed', () => { const m = explain([busy, '{"error":{"code":400,"message":"API key not valid"}}']); assert.match(m, /All Gemini keys failed/); assert.match(m, /key 2/); });
test('no attempts at all (out of time) is not reported as overload', () => assert.match(explain([]), /All Gemini keys failed/));

test('a timeout (504) counts as busy, like a 503', () => { assert.ok(isBusy('{"error":{"code":504,"status":"DEADLINE_EXCEEDED"}}')); assert.ok(!isQuota('{"error":{"code":504,"status":"DEADLINE_EXCEEDED"}}')); });
test('the wait after overload doubles and stops at 15 minutes', () => { assert.deepEqual([0, 1, 2, 3, 4, 9].map(backoffMs), [120_000, 240_000, 480_000, 900_000, 900_000, 900_000]); });
test("Google's retryDelay is read from a 429, and 0 when absent", () => {
  assert.equal(retryDelayMs('{"error":{"details":[{"retryDelay":"16133s"}]}}'), 16_133_000);
  assert.equal(retryDelayMs(quota), 0); assert.equal(retryDelayMs('not json'), 0);
});
test('the daily limit resets at midnight Pacific (08:00 UTC in November)', () => {
  const at = (s: string) => Date.parse(s);
  assert.equal(nextPacificMidnight(at('2026-11-18T07:59:00Z')), at('2026-11-18T08:00:00Z'));
  assert.equal(nextPacificMidnight(at('2026-11-18T08:00:00Z')), at('2026-11-19T08:00:00Z'));
  assert.equal(lastPacificMidnight(at('2026-11-18T20:00:00Z')), at('2026-11-18T08:00:00Z'));
});

test('lanes: main model on free keys, then paid key, then the fallback model the same way', () => {
  assert.deepEqual(lanesFor('m', 'f', true).map(pauseKey), ['pause:m', 'pause:m:paid', 'pause:f', 'pause:f:paid']);
  assert.deepEqual(lanesFor('m', 'f', false).map(pauseKey), ['pause:m', 'pause:f']);
});
test('lanes: no fallback when it is switched off or the same as the main model', () => {
  assert.deepEqual(lanesFor('m', '', true).map(pauseKey), ['pause:m', 'pause:m:paid']);
  assert.deepEqual(lanesFor('m', 'm', false).map(pauseKey), ['pause:m']);
});
