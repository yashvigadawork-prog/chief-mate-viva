import test from 'node:test';
import assert from 'node:assert/strict';
import { problems } from '../src/lib/voyage/checks.ts';

const facts = 'Officer sea time 26 months 4 days. Total 44 months 16 days. M.V. Paras 29,990 GRT.';
const ok = 'Good day Priya,\n\nI am a Second Officer with 26 months of officer sea time on bulk carriers. I am available immediately and my CV is attached for ABC Marine.\n\nYours sincerely,\nW';

test('a short plain email passes', () => assert.deepEqual(problems({ subject: 'Second Officer | Bulk Carrier | Available immediately', body: ok }, 'ABC Marine', facts), []));
test('"I am writing to" is allowed', () => assert.deepEqual(problems({ subject: 'Second Officer | Bulk Carrier | Available now', body: 'Good day,\n\nI am writing to apply to ABC Marine as Second Officer.\n\nYours sincerely,\nW' }, 'ABC Marine', facts), []));
test('stock phrases are flagged', () => assert.ok(problems({ body: 'I hope this email finds you well. ABC Marine' }, 'ABC Marine').some(x => /Stock phrase/.test(x))));
test('numbers not in the fact list are flagged', () => assert.ok(problems({ body: 'ABC Marine. I have 8 years at sea.\n\nYours sincerely,\nW' }, 'ABC Marine', facts).some(x => /not in your fact list: 8/.test(x))));
test('numbers in the fact list are fine', () => assert.ok(!problems({ body: 'ABC Marine. 44 months at sea.\n\nYours sincerely,\nW' }, 'ABC Marine', facts).some(x => /fact list/.test(x))));
test('long emails are flagged', () => assert.ok(problems({ body: 'ABC Marine ' + 'word '.repeat(160) }, 'ABC Marine').some(x => /words/.test(x))));
