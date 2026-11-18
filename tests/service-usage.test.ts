import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAccount, flagFor, SERVICES } from '../src/lib/service-usage.ts';

// Shapes copied from what each service really returned (personal fields removed).
const tavily = { account: { current_plan: 'Researcher', plan_usage: 468, plan_limit: 1000, search_usage: 428 } };
const serper = { balance: 2497, rateLimit: 5 };
const serpapi = { plan_name: 'Free Plan', searches_per_month: 250, plan_searches_left: 249, total_searches_left: 249, this_month_usage: 1, plan_renewal_date: '2026-12-14' };
const hunter = { data: { plan_name: 'Free', reset_date: '2026-12-15', requests: { credits: { used: 3.5, available: 50, remaining: 46.5 } } } };

test('each service answer is read into used, limit and remaining', () => {
  assert.deepEqual(parseAccount('tavily', tavily), { plan: 'Researcher', used: 468, limit: 1000, remaining: 532 });
  assert.deepEqual(parseAccount('serper', serper), { remaining: 2497 });
  assert.deepEqual(parseAccount('serpapi', serpapi), { plan: 'Free Plan', used: 1, limit: 250, remaining: 249, resets: '2026-12-14' });
  assert.deepEqual(parseAccount('hunter', hunter), { plan: 'Free', used: 3.5, limit: 50, remaining: 46.5, resets: '2026-12-15' });
});
test('an unknown or broken answer is null, never a crash', () => { assert.equal(parseAccount('tavily', {}), null); assert.equal(parseAccount('hunter', 'oops'), null); assert.equal(parseAccount('exa', { a: 1 }), null); });
test('plenty left is ok', () => assert.equal(flagFor(parseAccount('tavily', tavily), { last: ['ok', 'ok'] }).level, 'ok'));
test('under 20% is watch, under 10% is action, zero is action', () => {
  const a = (remaining: number) => flagFor({ used: 1000 - remaining, limit: 1000, remaining }, { last: [] });
  assert.equal(a(190).level, 'watch'); assert.equal(a(90).level, 'action'); assert.equal(a(0).level, 'action');
});
test('a balance with no plan size uses fixed thresholds', () => {
  assert.equal(flagFor({ remaining: 2497 }, { last: [] }).level, 'ok'); assert.equal(flagFor({ remaining: 120 }, { last: [] }).level, 'watch'); assert.equal(flagFor({ remaining: 10 }, { last: [] }).level, 'action');
});
test('three refusals in a row that look like a credit or key problem is action; other failures are only watch', () => {
  assert.equal(flagFor(null, { last: ['fail', 'fail', 'fail'], lastError: '429 Too Many Requests' }).level, 'action');
  assert.equal(flagFor(null, { last: ['fail', 'fail', 'fail'], lastError: 'fetch failed' }).level, 'watch');
  assert.equal(flagFor(null, { last: ['fail', 'ok', 'fail'], lastError: '429' }).level, 'ok');
});
test('services keep the order the app tries them in, and Exa and TinyFish are marked as having no usage endpoint', () => {
  assert.deepEqual(SERVICES.map(s => s.id), ['tavily', 'exa', 'tinyfish', 'serper', 'serpapi', 'hunter']);
  assert.deepEqual(SERVICES.filter(s => s.noApi).map(s => s.id), ['exa', 'tinyfish']);
});
