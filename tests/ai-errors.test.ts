import test from 'node:test';
import assert from 'node:assert/strict';
import { explain, isBusy, isQuota } from '../src/lib/ai-errors.ts';

const busy = '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}';
const quota = '{"error":{"code":429,"message":"You exceeded your current quota, please check your plan","status":"RESOURCE_EXHAUSTED"}}';

test('503 is busy, 429 is quota, not each other', () => { assert.ok(isBusy(busy)); assert.ok(!isQuota(busy)); assert.ok(isQuota(quota)); assert.ok(!isBusy(quota)); });
test('all keys busy gives the overload message, not raw JSON', () => { const m = explain([busy, busy, busy]); assert.match(m, /overloaded/); assert.doesNotMatch(m, /\{"error"/); });
test('all keys over quota gives the daily-limit message', () => assert.match(explain([quota, quota]), /daily limit/));
test('busy plus quota is explained in plain words', () => { const m = explain([quota, busy, busy]); assert.match(m, /overloaded/); assert.match(m, /one key has also used up the daily limit/); assert.doesNotMatch(m, /\{"error"/); });
test('an unknown error keeps the technical detail so it can be diagnosed', () => { const m = explain([busy, '{"error":{"code":400,"message":"API key not valid"}}']); assert.match(m, /All Gemini keys failed/); assert.match(m, /key 2/); });
test('no attempts at all (out of time) is not reported as overload', () => assert.match(explain([]), /All Gemini keys failed/));
