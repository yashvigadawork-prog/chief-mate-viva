import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPhone, findPhones, telHref, waHref } from '../src/lib/voyage/phone.ts';

test('cleans a number and flags a missing country code', () => {
  assert.deepEqual(cleanPhone('+91 98765-43210'), { num: '+919876543210', intl: true });
  assert.deepEqual(cleanPhone('0044 20 7946 0958'), { num: '+442079460958', intl: true });
  assert.deepEqual(cleanPhone('022 2345 6789'), { num: '02223456789', intl: false });
});
test('rejects junk', () => { for (const x of ['', 'abc', '12345', '+1 2', '1234567890123456', '98a76']) assert.equal(cleanPhone(x), null); });
test('tel and WhatsApp links', () => {
  assert.equal(telHref(cleanPhone('+91 98765 43210')!), 'tel:+919876543210');
  assert.equal(waHref(cleanPhone('+91 98765 43210')!, 'Hi there'), 'https://wa.me/919876543210?text=Hi%20there');
  assert.equal(waHref(cleanPhone('022 2345 6789')!), null);
});
test('finds only numbers written with a + country code', () => {
  assert.deepEqual(findPhones('Call +65 6123 4567 or +91-22-2345-6789. Since 2019-04-12 we ship. Ref 987654321.'), ['+6561234567', '+912223456789']);
});
