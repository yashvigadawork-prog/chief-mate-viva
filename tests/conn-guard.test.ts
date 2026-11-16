import test from 'node:test';
import assert from 'node:assert/strict';
import { ConnGuard } from '../src/lib/conn-guard.ts';

test('an error followed by a close of the same attempt starts only one reconnect', () => { const g = new ConnGuard(); const a = g.next(); assert.equal(g.firstDrop(a), true); assert.equal(g.firstDrop(a), false); });
test('events from an older attempt are ignored once a new one has started', () => { const g = new ConnGuard(); const a = g.next(); const b = g.next(); assert.equal(g.live(a), false); assert.equal(g.firstDrop(a), false); assert.equal(g.live(b), true); });
test('a later attempt can drop on its own', () => { const g = new ConnGuard(); const a = g.next(); g.firstDrop(a); const b = g.next(); assert.equal(g.firstDrop(b), true); });
