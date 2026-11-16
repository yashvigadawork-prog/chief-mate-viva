import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pool } from '../src/lib/pool.ts';

const files = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(p) ? [p] : []; });
const src = files('src');

// Rule 1 (AI_RULES.md): text-model calls go through src/lib/ai.ts only; live voice connections only through the two known places.
test('no code calls the text model except src/lib/ai.ts', () => {
  const bad = src.filter(f => f !== 'src/lib/ai.ts' && /\.generateContent(Stream)?\(/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, [], 'use generate() from src/lib/ai.ts instead');
});
test('live voice connections only in the exam client and the voice sampler', () => {
  const ok = new Set(['src/lib/live-client.ts', 'src/components/voice-sampler.tsx']);
  const bad = src.filter(f => !ok.has(f) && /\.live\.connect\(/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
});

test('pool never runs more than n at once and keeps the order', async () => {
  let now = 0, peak = 0;
  const out = await pool([1, 2, 3, 4, 5, 6], 2, async x => { now++; peak = Math.max(peak, now); await new Promise(r => setTimeout(r, 5)); now--; return x * 10; });
  assert.deepEqual(out, [10, 20, 30, 40, 50, 60]); assert.equal(peak, 2);
});
test('pool with an empty list or n of 0 still finishes', async () => { assert.deepEqual(await pool([], 3, async x => x), []); assert.deepEqual(await pool([1, 2], 0, async x => x), [1, 2]); });
test('pool passes an error up', async () => { await assert.rejects(() => pool([1, 2], 2, async x => { if (x === 2) throw new Error('boom'); return x; }), /boom/); });

// The marking test must use the app's real marking rules, not a stale copy.
test('the marking test script reads the rules from scoring.ts', () => {
  assert.match(readFileSync('src/lib/scoring.ts', 'utf8'), /const RULES = `[\s\S]*?`;/);
  assert.ok(readFileSync('scripts/eval-marking.mjs', 'utf8').includes("match(/const RULES = `([\\s\\S]*?)`;/)"));
});
