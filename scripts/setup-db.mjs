// Creates tables and loads syllabus, syllabus-based questions, rubric, profiles, config.
// Safe to re-run: it never deletes sessions or scores.
import { readFileSync } from 'node:fs';
import { pool, q } from './_env.mjs';
import { SYLLABUS } from '../data/syllabus.mjs';
import { RUBRIC_CATEGORIES, RUBRIC_BANDS, PROFILES, APP_CONFIG } from '../data/config.mjs';

await pool.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));

let sort = 0;
for (const [code, title, parent, items] of SYLLABUS) {
  await q(`INSERT INTO topics(code,title,parent_code,sort,is_leaf) VALUES ($1,$2,NULL,$3,$4)
           ON CONFLICT (code) DO UPDATE SET title=$2, sort=$3, is_leaf=$4, items=$5`, [code, title, ++sort, !!items, JSON.stringify(items ?? {})]);
}
for (const [code, , parent] of SYLLABUS) if (parent) await q('UPDATE topics SET parent_code=$2 WHERE code=$1', [code, parent]);

await q(`INSERT INTO topics(code,title,parent_code,sort,is_leaf,items) VALUES ('OFF','Off-syllabus questions (asked in real exams, not in the syllabus)',NULL,9999,true,'{}') ON CONFLICT (code) DO NOTHING`);
let nq = 0;
for (const [code, , , items] of SYLLABUS) {
  for (const [verb, list] of Object.entries(items ?? {})) for (const item of list) {
    const text = `${verb}: ${item}`;
    await q(`INSERT INTO questions(topic_code,text,kind,source_ref,tag_method)
             VALUES ($1,$2,'syllabus',$3,'syllabus') ON CONFLICT DO NOTHING`, [code, text, `Syllabus ${code}`]);
    nq++;
  }
}
for (const [code, title, , items] of SYLLABUS) if (items && !Object.keys(items).length) { // heading-only leaf (14.5)
  await q(`INSERT INTO questions(topic_code,text,kind,source_ref,tag_method) VALUES ($1,$2,'syllabus',$3,'syllabus') ON CONFLICT DO NOTHING`,
    [code, `Explain: ${title}`, `Syllabus ${code}`]);
}
for (const c of RUBRIC_CATEGORIES)
  await q(`INSERT INTO rubric_categories(key,tier,name,descriptor,sort) VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (key) DO UPDATE SET tier=$2,name=$3,descriptor=$4,sort=$5`, [c.key, c.tier, c.name, c.descriptor, c.sort]);
for (const b of RUBRIC_BANDS)
  await q(`INSERT INTO rubric_bands(score,label,description) VALUES ($1,$2,$3)
           ON CONFLICT (score) DO UPDATE SET label=$2, description=$3`, [b.score, b.label, b.description]);
for (const p of PROFILES)
  await q(`INSERT INTO examiner_profiles(key,name,tactics) VALUES ($1,$2,$3)
           ON CONFLICT (key) DO UPDATE SET name=$2, tactics=$3`, [p.key, p.name, p.tactics]);
for (const [k, v] of Object.entries(APP_CONFIG)) // 'voice' is chosen in the app, so never overwrite it
  await q(`INSERT INTO app_config(key,value) VALUES ($1,$2) ON CONFLICT (key) DO ${k === 'voice' ? 'NOTHING' : 'UPDATE SET value=$2'}`, [k, JSON.stringify(v)]);
await q(`INSERT INTO topic_mastery(topic_code) SELECT code FROM topics WHERE is_leaf ON CONFLICT DO NOTHING`);

const [{ n: topics }] = await q('SELECT count(*)::int n FROM topics WHERE is_leaf');
const [{ n: qs }] = await q('SELECT count(*)::int n FROM questions');
console.log(`OK: ${topics} leaf topics, ${qs} questions in bank (${nq} from syllabus)`);
await pool.end();
