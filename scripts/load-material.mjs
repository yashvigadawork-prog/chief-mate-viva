// Splits extracted study text into ~1500 character searchable pieces (page numbers kept).
import { readdirSync, readFileSync } from 'node:fs';
import { pool, q } from './_env.mjs';
const dir = new URL('../materials/text/', import.meta.url);
const SKIP = /Oral-Ques|Orals-Surveyor/; // the two question banks
const only = process.argv[2]; // optional: reload just this one file (name without .txt) and leave every other chunk, and its id, alone
if (only) await q('DELETE FROM material_chunks WHERE doc=$1', [only]); else await q('TRUNCATE material_chunks RESTART IDENTITY');
let total = 0; const report = [];
for (const f of readdirSync(dir).filter(f => f.endsWith('.txt') && !SKIP.test(f) && (!only || f === only + '.txt'))) {
  const doc = f.replace(/\.txt$/, '');
  const pages = readFileSync(new URL(f, dir), 'utf8').split(/\n\n=== PAGE (\d+) ===\n/).slice(1);
  let buf = '', from = null, to = null, n = 0;
  const flush = async () => { if (buf.trim().length > 40) { await q('INSERT INTO material_chunks(doc,page_from,page_to,content) VALUES ($1,$2,$3,$4)', [doc, from, to, buf.trim()]); n++; } buf = ''; from = null; };
  for (let i = 0; i < pages.length; i += 2) {
    const page = +pages[i], text = pages[i + 1].replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
    if (from === null) from = page;
    buf += text + '\n'; to = page;
    if (buf.length > 1500) await flush();
  }
  await flush(); total += n; report.push(`${n}\t${doc}`);
}
console.log(report.join('\n')); console.log('chunks:', total);
await pool.end();
