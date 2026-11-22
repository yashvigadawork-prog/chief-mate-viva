import test from 'node:test';
import assert from 'node:assert/strict';
import { autoApproveDecision, type AutoApproveInput } from '../src/lib/pack-approval.ts';

const clean: AutoApproveInput = { checks: { ok: true, reasons: [], items: 8, verified: 8 }, insufficient: false, essentialCount: 4, modelAnswerCount: 2, ownerApprovedExists: false };
const no = (p: Partial<AutoApproveInput>) => autoApproveDecision({ ...clean, ...p });

test('a pack that passed every check is approved', () => assert.deepEqual(autoApproveDecision(clean), { ok: true, minor: false }));
test('a pack with no checks (quote version off) is never approved', () => assert.equal(no({ checks: undefined }).ok, false));
test('a flagged pack is never approved', () => assert.equal(no({ checks: { ok: false, reasons: ['x'], items: 8, verified: 5 } }).ok, false));
test('an insufficient pack is never approved, even if the checks say ok', () => assert.equal(no({ insufficient: true }).ok, false));
test('unverified items block approval even if ok says true', () => assert.equal(no({ checks: { ok: true, reasons: [], items: 8, verified: 7 } }).ok, false));
test('an empty pack (no items) is not approved', () => assert.equal(no({ checks: { ok: true, reasons: [], items: 0, verified: 0 } }).ok, false));
test('fewer than 3 essential points, or no model answer, is not approved', () => { assert.equal(no({ essentialCount: 2 }).ok, false); assert.equal(no({ modelAnswerCount: 0 }).ok, false); });
test('a new draft never replaces a version the owner approved', () => assert.equal(no({ ownerApprovedExists: true }).ok, false));

test('only minor flags: approved, but marked minor', () => assert.deepEqual(no({ checks: { ok: false, serious: false, reasons: ['relies on web'], items: 8, verified: 8 } }), { ok: true, minor: true }));
test('a serious flag is never approved', () => assert.equal(no({ checks: { ok: false, serious: true, reasons: ['x'], items: 8, verified: 8 } }).ok, false));
