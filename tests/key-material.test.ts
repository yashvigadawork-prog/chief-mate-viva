import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the F2 Anuj revision notes are key material and retrieval ranks key docs higher', () => {
  const s = readFileSync(new URL('../src/lib/material.ts', import.meta.url), 'utf8');
  assert.match(s, /KEY_DOCS = \[[^\]]*'F2 Anuj Final Rev'/);
  assert.match(s, /doc = ANY\(\$4::text\[\]\) THEN 1\.5/); assert.match(s, /KEY_DOCS\]/);
});
