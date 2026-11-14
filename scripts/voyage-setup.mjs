// Creates the VOYAGE tables and loads the starting company list Warren supplied (tiers are HIS starting classifications, not verified rankings).
import { readFileSync } from 'node:fs';
import { pool, q } from './_env.mjs';
await pool.query(readFileSync(new URL('../db/voyage.sql', import.meta.url), 'utf8'));
const key = n => n.toLowerCase().replace(/&/g, 'and').replace(/\b(ltd|limited|group|pvt|private|llc|gmbh|shipmanagement|ship management|maritime|marine|services|co)\b/g, '').replace(/[^a-z0-9]+/g, '');
const SEED = [
  ['Anglo-Eastern', '1', false], ['Fleet Management', '1', false], ['Bernhard Schulte Shipmanagement (BSM)', '1', false], ['Synergy Marine Group', '1', false], ['V.Group / V.Ships', '1', false],
  ['Wallem', '2', false], ['Thome Group', '2', false], ['OSM Maritime', '2', false], ['Columbia Shipmanagement', '2', false], ['Döhle', '2', false],
  ['Maersk', '3', false], ['MSC', '3', false],
  ['Starship', null, true], ['Elegant Ship Management', null, true], ['Arka Global', null, true],
];
let added = 0;
for (const [name, tier, depri] of SEED) {
  const r = await q(`INSERT INTO voyage_companies(name,name_key,tier,tier_by,deprioritised,warm,added_by,notes) VALUES ($1,$2,$3,'user-supplied starting tier',$4,$4,'seed',$5) ON CONFLICT (name_key) DO NOTHING RETURNING id`,
    [name, key(name), tier, depri, depri ? 'Warm re-approach: deprioritised by Warren, not excluded.' : 'Starting tier supplied by Warren; not independently verified.']);
  if (r.length) added++;
}
await q(`INSERT INTO voyage_companies(name,name_key,tier,tier_by,deprioritised,warm,added_by,notes) VALUES ('Anglo-Eastern (past contracts)','angloeasternpastcontracts',NULL,'user-supplied starting tier',true,true,'seed','Deprioritised by Warren: past contracts. Warm re-approach, not excluded.') ON CONFLICT DO NOTHING`);
console.log('VOYAGE tables ready. Companies:', (await q('select count(*)::int n from voyage_companies'))[0].n, `(new this run: ${added})`);
await pool.end();
