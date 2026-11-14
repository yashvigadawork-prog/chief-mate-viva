import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { buildMime } from '../src/lib/voyage/mime.ts';

test('the exact CV bytes and the exact body are in the message', () => {
  const cv = randomBytes(5000); const body = 'Dear Priya,\n\nSecond Officer application – available immediately.\n';
  const raw = buildMime({ to: 'priya@example.com', subject: 'Second Officer application – Bulk Carriers (Immediately Available)', body, cv: { filename: 'Warren_CV.pdf', mime: 'application/pdf', data: cv } });
  const boundary = raw.match(/boundary="([^"]+)"/)![1]; const parts = raw.split(`--${boundary}`).slice(1, -1);
  assert.equal(parts.length, 2);
  const text = Buffer.from(parts[0].split('\r\n\r\n')[1].replace(/\r\n/g, ''), 'base64').toString('utf8'); assert.equal(text, body);
  const att = parts[1].split('\r\n\r\n')[1].replace(/\r\n/g, ''); assert.ok(Buffer.from(att, 'base64').equals(cv)); assert.match(parts[1], /filename="Warren_CV.pdf"/);
  assert.match(raw, /^To: priya@example.com/m); assert.match(raw, /Subject: =\?UTF-8\?B\?/); // non-ASCII subject encoded safely
});
test('follow-ups thread onto the original message', () => {
  const raw = buildMime({ to: 'a@b.com', subject: 'Re: x', body: 'hi', cv: { filename: 'c.pdf', mime: 'application/pdf', data: Buffer.from('x') }, inReplyTo: '<abc@mail>' });
  assert.match(raw, /In-Reply-To: <abc@mail>/); assert.match(raw, /References: <abc@mail>/);
});
