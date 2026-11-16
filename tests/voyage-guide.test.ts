import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, progress, visible } from '../src/lib/voyage/guide.ts';

const allAuto = Object.fromEntries(ITEMS.filter(i => i.auto).map(i => [i.id, true]));

test('nothing done at the start', () => { const p = progress({}, []); assert.equal(p.done, 0); assert.equal(p.allDone, false); assert.equal(p.total, ITEMS.filter(i => !i.optional).length); });
test('auto items follow the real state, manual items follow the ticks', () => {
  const p = progress({ cv: true }, ['guide']); assert.equal(p.rows.find(r => r.id === 'cv')!.done, true); assert.equal(p.rows.find(r => r.id === 'guide')!.done, true); assert.equal(p.rows.find(r => r.id === 'templates')!.done, false);
});
test('a manual tick cannot tick an auto item', () => assert.equal(progress({}, ['cv']).rows.find(r => r.id === 'cv')!.done, false));
test('the optional Hunter item does not hold the checklist open', () => { const a = { ...allAuto, hunter: false }; const p = progress(a, ['templates', 'guide']); assert.equal(p.allDone, true); });
test('all done needs the manual items too', () => assert.equal(progress(allAuto, []).allDone, false));
test('the card hides when done, unless Warren asked to see it again', () => { assert.equal(visible(false, false), true); assert.equal(visible(true, false), false); assert.equal(visible(true, true), true); });

import { hrefFor } from '../src/lib/voyage/guide.ts';
const item = (id: string) => ITEMS.find(i => i.id === id)!;
test('company tasks open the chosen company at the right step', () => {
  const t = { research: 7, contact: 8, sent: 9 };
  assert.equal(hrefFor(item('research'), t), '/voyage/companies/7#fit');
  assert.equal(hrefFor(item('contact'), t), '/voyage/companies/8#people');
  assert.equal(hrefFor(item('sent'), t), '/voyage/companies/9#outreach');
});
test('with no company to pick, tasks fall back to the list; Setup tasks never change', () => {
  assert.equal(hrefFor(item('research'), {}), '/voyage/companies');
  assert.equal(hrefFor(item('cv'), { research: 7 }), '/voyage/setup#cv');
});
