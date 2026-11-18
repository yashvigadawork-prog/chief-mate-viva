import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, rank, usable } from '../src/lib/voyage/relevance.ts';
import { findHits, htmlToText, pair } from '../src/lib/voyage/pages.ts';

test('crewing mailbox next to Mumbai is India seafarer recruitment, with the reason', () => {
  const l = classify({ email: 'crewing@acme.com', context: 'Crewing department, Mumbai office: crewing@acme.com. Apply for deck officer vacancies.' });
  assert.equal(l.purpose, 'recruitment'); assert.equal(l.region, 'india'); assert.match(l.why, /crewing/i); assert.match(l.why, /mumbai/i);
});
test('sales desk is not recruitment', () => { const l = classify({ email: 'sales@acme.com', context: 'Chartering and sales enquiries: sales@acme.com' }); assert.equal(l.purpose, 'not_recruitment'); assert.equal(usable({ purpose: l.purpose, region: l.region }), false); });
test('a general mailbox with no other words stays unknown, never guessed', () => { const l = classify({ email: 'info@acme.com', context: 'Contact us: info@acme.com' }); assert.equal(l.purpose, 'unknown'); assert.equal(l.region, 'unknown'); assert.match(l.why, /General mailbox/); });
test('+91 is proven India; another code is outside India', () => {
  assert.equal(classify({ phone: '+912223456789', context: 'Crewing +91 22 2345 6789' }).region, 'india');
  const o = classify({ phone: '+6561234567', context: 'Crewing +65 6123 4567' }); assert.equal(o.region, 'outside'); assert.equal(usable({ purpose: o.purpose, region: o.region }), false);
});
test('a multi-office page: the place written closest to the contact wins', () => {
  const ctx = 'Singapore head office: info@acme.com ......................................................... Mumbai crewing office: crewing.india@acme.com';
  assert.equal(classify({ email: 'crewing.india@acme.com', context: ctx }).region, 'india'); assert.equal(classify({ email: 'info@acme.com', context: ctx }).region, 'outside');
});
test('a .in email and an india page address count, a .sg email does not', () => {
  assert.equal(classify({ email: 'hr@acme.co.in', context: '' }).region, 'india'); assert.equal(classify({ email: 'hr@acme.com.sg', context: '' }).region, 'outside');
  assert.equal(classify({ email: 'jobs@acme.com', context: '', url: 'https://acme.com/india/careers' }).region, 'india');
});
test('mixed wording is not forced', () => { assert.equal(classify({ email: 'info@acme.com', context: 'Operations and crewing queries: info@acme.com' }).purpose, 'unknown'); });
test('ranking: confirmed, India recruitment, unknown, outside, not recruitment', () => {
  const r = (c: any) => rank(c); assert.ok(r({ confirmed: true }) > r({ purpose: 'recruitment', region: 'india' })); assert.ok(r({ purpose: 'recruitment', region: 'india' }) > r({ purpose: 'recruitment', region: 'unknown' }));
  assert.ok(r({ purpose: 'recruitment', region: 'unknown' }) > r({ purpose: 'unknown', region: 'unknown' })); assert.ok(r({ purpose: 'unknown', region: 'unknown' }) > r({ region: 'outside' })); assert.ok(r({ region: 'outside' }) > r({ purpose: 'not_recruitment' }));
  assert.equal(usable({ purpose: 'not_recruitment', confirmed: true }), true);
});
test('pages: mailto and tel links, entities and junk addresses', () => {
  const html = '<html><script>var a="x@y.com"</script><div><h3>Mumbai office</h3><a href="mailto:crewing@acme.com">Email us</a><br>Tel: <a href="tel:+912223456789">call</a> <img src="logo@2x.png"> contact&#64;acme.com</div></html>';
  const t = htmlToText(html); const h = findHits(t);
  assert.deepEqual(h.map(x => x.value).sort(), ['+912223456789', 'contact@acme.com', 'crewing@acme.com']);
  assert.ok(!h.some(x => x.value.includes('logo')) && !h.some(x => x.value === 'x@y.com'));
});
test('an email and phone side by side become one contact; a far one stays separate', () => {
  const t = 'Crewing: crewing@acme.com  Tel +91 22 2345 6789\n' + 'x'.repeat(900) + '\nAccounts +91 22 9999 0000';
  const rows = pair(findHits(t)); assert.equal(rows.length, 2); assert.deepEqual(rows[0], { email: 'crewing@acme.com', phone: '+912223456789', window: rows[0].window }); assert.equal(rows[1].phone, '+912299990000');
});
