import test from 'node:test';
import assert from 'node:assert/strict';
import { companyKey } from '../src/lib/voyage/names.ts';

test('the same company written differently has the same key', () => {
  assert.equal(companyKey('Synergy Marine Group'), companyKey('SYNERGY MARINE'));
  assert.equal(companyKey('Maersk Ltd.'), companyKey('maersk'));
  assert.equal(companyKey('Bernhard Schulte Shipmanagement (BSM)'), companyKey('Bernhard Schulte (BSM)'));
});
test('different companies keep different keys', () => assert.notEqual(companyKey('Wallem Group'), companyKey('Thome Group')));
