// Loads the supplied surveyor/captain questions into the bank (original wording, with source).
// Re-runnable: updates tags, never duplicates.
import { readFileSync } from 'node:fs';
import { pool, q } from './_env.mjs';
import { tag } from '../data/tagging.mjs';
const list = JSON.parse(readFileSync(new URL('../data/supplied-questions.json', import.meta.url), 'utf8'));
await q(`DELETE FROM questions WHERE kind='supplied' AND id NOT IN (SELECT question_id FROM session_questions)`); // rebuild from source files
let n = 0, tagged = 0;
const JUNK = /^(SB KUMAR|BS RAO|Nop\.?|F2 & F3|Function 2|Many easy|Asked me to come back|\(?Dnt|I told stop|How many\.?|Tropical zone\.?)$/i;
for (const x of list) {
  if (JUNK.test(x.text) || x.text.length < 6) continue;
  const code = tag(x.text);
  const ref = `${x.source}, p${x.page}${x.date ? ', ' + x.date : ''}`;
  await q(`INSERT INTO questions(topic_code,text,kind,source_ref,tag_method,notes) VALUES ($1,$2,'supplied',$3,$4,$5)
           ON CONFLICT (kind,text,source_ref) DO UPDATE SET topic_code=EXCLUDED.topic_code, tag_method=EXCLUDED.tag_method, notes=EXCLUDED.notes`,
    [code, x.text, ref, code ? 'keyword' : null, JSON.stringify(x.notes ?? [])]);
  n++; if (code) tagged++;
}
console.log(`supplied questions: ${n}, tagged ${tagged}, untagged ${n - tagged}`);
const rows = await q(`SELECT topic_code, count(*)::int n FROM questions WHERE kind='supplied' GROUP BY 1 ORDER BY 1`);
console.log(rows.map(r => `${r.topic_code ?? 'UNTAGGED'}:${r.n}`).join('  '));
await pool.end();
