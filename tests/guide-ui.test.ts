import test from 'node:test';
import assert from 'node:assert/strict';
import { barText, cardInfo, splitByUse, tally, usedText } from '../src/lib/guide-ui.ts';

const P = (pack_status: string | null, pack_insufficient: boolean | null = null, approved_by: string | null = null) => ({ pack_status, pack_insufficient, approved_by });

test('each state has one plain label and one action', () => {
  assert.deepEqual(cardInfo(P('approved')), { state: 'ready', label: 'Ready', tone: 'good', action: 'none' });
  assert.equal(cardInfo(P('approved', false, 'auto')).label, 'Ready, checked automatically');
  assert.equal(cardInfo(P('draft', false)).action, 'check');
  assert.equal(cardInfo(P('draft', true)).action, 'swap');
  assert.equal(cardInfo(P('rejected')).action, 'swap');
  assert.equal(cardInfo(P(null)).action, 'make');
});
test('a draft whose flag is unknown is treated as needing a check, never as ready', () => assert.equal(cardInfo(P('draft', null)).state, 'check'));
test('an approved guide is ready even if an older draft was insufficient', () => assert.equal(cardInfo(P('approved', true)).state, 'ready'));
test('only approved guides count as ready, the same rule the server uses to allow Continue', () => {
  const t = tally([P('approved'), P('approved', false, 'auto'), P('draft', false), P('draft', true), P(null), P('rejected')]);
  assert.deepEqual(t, { total: 6, ready: 2, check: 1, failed: 2, none: 1, allReady: false });
  assert.equal(tally([P('approved'), P('approved')]).allReady, true);
  assert.equal(tally([]).allReady, false);
});
test('the bottom line says what is left', () => {
  assert.equal(barText(tally([P('approved'), P('approved')])), 'All 2 questions are ready.');
  assert.equal(barText(tally([P('approved'), P('draft', false), P(null)])), '1 of 3 ready. 1 needs your check, 1 still to get ready.');
  assert.equal(barText(tally([P('draft', true), P('draft', false), P('draft', false)])), '0 of 3 ready. 2 need your check, 1 couldn\'t be prepared.');
});
test('used text: New, or how often and when', () => {
  assert.equal(usedText(0), 'New'); assert.equal(usedText(0, '2026-11-14T10:00:00Z'), 'New');
  assert.match(usedText(1, '2026-11-14T10:00:00Z'), /^Used 1 time, last 14 Nov$/); assert.match(usedText(2, '2026-11-14T10:00:00Z'), /^Used 2 times, last 14 Nov$/);
  assert.equal(usedText(3), 'Used 3 times');
});
test('not-used-yet guides stay in front, used ones are separate', () => {
  const r = splitByUse([{ id: 1, used_count: 0 }, { id: 2, used_count: 2 }, { id: 3, used_count: 0 }]);
  assert.deepEqual([r.fresh.map(x => x.id), r.used.map(x => x.id)], [[1, 3], [2]]);
});

test('a seriously flagged draft is "failed" with a swap, and a minor-approved guide says it leans on web sources', () => {
  assert.equal(cardInfo({ pack_status: 'draft', pack_insufficient: false, pack_serious: true }).action, 'swap');
  assert.equal(cardInfo({ pack_status: 'approved', pack_insufficient: false, approved_by: 'auto_minor' }).label, 'Ready, from web sources');
});
