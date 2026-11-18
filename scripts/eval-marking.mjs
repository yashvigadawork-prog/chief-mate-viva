// Marking test (rule 3 in AI_RULES.md). Marks the same answers under different settings, several times each, and compares them with the first setting.
//   node scripts/eval-marking.mjs --settings=g1,g3 --repeats=2 [--model=gemini-3.8-flash] [--key=3] [--only=liq-good,tank-unsafe] [--pause=13]
// A setting is a thinking level (default, low, medium, high) or a group size: g1 = one question per request (what the app does today), g3 = three questions
// in one request, g8 = all eight. Groups use the app's own prompt (src/lib/marking-prompt.ts), so a PASS here is about the real thing.
// It costs requests: one per question (g1) or per group, per repeat, per setting. The free tier has a small daily limit, so run small, or use billing.
import { readFileSync } from 'node:fs';
import { GoogleGenAI } from '@google/genai';
import { q, pool } from './_env.mjs';
import { groupPrompt, singlePrompt } from '../src/lib/marking-prompt.ts';

const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1];
const settings = arg('settings', 'default,low').split(','); const repeats = +arg('repeats', 3); const model = arg('model', process.env.GEMINI_MODEL || 'gemini-3.8-flash');
const keyNo = arg('key', '3'); const only = arg('only', '').split(',').filter(Boolean); const pause = +arg('pause', 13) * 1000;
const { cases: all } = JSON.parse(readFileSync(new URL('./eval-cases.json', import.meta.url), 'utf8')); const cases = all.filter(c => !only.length || only.includes(c.id));
// Use the marking rules exactly as the app does, so this cannot drift.
const RULES = readFileSync(new URL('../src/lib/scoring.ts', import.meta.url), 'utf8').match(/const RULES = `([\s\S]*?)`;/)[1];
const ai = new GoogleGenAI({ apiKey: process.env[`GEMINI_API_KEY_${keyNo}`], httpOptions: { apiVersion: 'v1beta' } });
const cats = await q(`SELECT key, name, descriptor FROM rubric_categories WHERE active AND tier=1 ORDER BY sort`);
const bands = await q(`SELECT score, label, description FROM rubric_bands ORDER BY score DESC`);
const norm = s => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const excerpts = {};
for (const c of cases) { const r = await q(`WITH qq AS (SELECT to_tsquery('english',$1) t) SELECT id, doc, page_from, content FROM material_chunks, qq WHERE tsv @@ qq.t ORDER BY ts_rank_cd(tsv, qq.t) DESC LIMIT 4`, [c.words.join(' | ')]); excerpts[c.id] = r.map(e => `[${e.id}] (${e.doc} p${e.page_from}) ${e.content.slice(0, 1800)}`).join('\n\n'); }
const rubric = `CATEGORIES (each scored 1-5, all equal weight):\n${cats.map(x => `- ${x.key}: ${x.name}. ${x.descriptor}`).join('\n')}\nSCORE BANDS:\n${bands.map(b => `${b.score} = ${b.label}: ${b.description}`).join('\n')}`;
const keys = cats.map(x => x.key);
const block = c => ({ id: c.id, topic: c.topic ?? '', question: c.question, quality: 'strong', excerpts: excerpts[c.id], web: 'none', convo: `EXAMINER: ${c.question}\nCANDIDATE: ${c.answer}` });
const sizeOf = s => (/^g\d+$/.test(s) ? Math.max(1, +s.slice(1)) : 1);
const thinking = s => (/^g\d+$/.test(s) || s === 'default' ? {} : { thinkingConfig: { thinkingLevel: s } });
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

const res = {}; let calls = 0; const total = settings.reduce((t, s) => t + chunks(cases, sizeOf(s)).length * repeats, 0); const used = {};
const record = (c, s, j, u, n) => { const sc = cats.map(x => Number(j?.scores?.[x.key]?.score)); const ev = cats.flatMap(x => j?.scores?.[x.key]?.evidence ?? []);
  (res[`${c.id}|${s}`] ??= []).push(sc.some(Number.isNaN) ? { fail: 'reply missing this question or its scores' } : { sc, safety: (j.safety_errors ?? []).filter(Boolean).length > 0, quotes: ev.length ? ev.filter(e => norm(e).length >= 8 && norm(c.answer).includes(norm(e))).length / ev.length : 0, think: (u.thoughtsTokenCount ?? 0) / n, out: (u.candidatesTokenCount ?? 0) / n }); };
for (const s of settings) for (let r = 0; r < repeats; r++) for (const unit of chunks(cases, sizeOf(s))) {
  calls++; used[s] = (used[s] ?? 0) + 1; process.stdout.write(`\r${calls}/${total} ${s} ${unit.map(c => c.id).join('+').slice(0, 40)}   `);
  try {
    const contents = unit.length === 1 ? singlePrompt(block(unit[0]), rubric, RULES, keys) : groupPrompt(unit.map(block), rubric, RULES, keys);
    const out = await ai.models.generateContent({ model, contents, config: { ...thinking(s) } });
    const j = JSON.parse(out.text.match(/\{[\s\S]*\}/)[0]); const u = out.usageMetadata ?? {};
    for (const c of unit) record(c, s, unit.length === 1 ? j : j.questions?.[c.id], u, unit.length);
  } catch (e) { for (const c of unit) (res[`${c.id}|${s}`] ??= []).push({ fail: String(e.message).slice(0, 80) }); }
  if (calls < total) await new Promise(r => setTimeout(r, pause));
}
console.log('\n');
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1); const f = n => n.toFixed(1);
const summary = {}; let failedExpect = 0;
console.log('case          setting   technical/judgement/safety (mean, min-max)      safety flagged  quotes ok  thinking  runs');
for (const c of cases) for (const s of settings) {
  const runs = (res[`${c.id}|${s}`] ?? []).filter(r => !r.fail); const bad = (res[`${c.id}|${s}`] ?? []).length - runs.length;
  if (!runs.length) { console.log(`${c.id.padEnd(13)} ${s.padEnd(9)} all ${bad} calls failed: ${(res[`${c.id}|${s}`] ?? []).map(r => r.fail).join(' / ')}`); continue; }
  const cols = cats.map((_, i) => runs.map(r => r.sc[i])); const flag = mean(runs.map(r => +r.safety));
  summary[`${c.id}|${s}`] = { means: cols.map(mean), flag };
  console.log(`${c.id.padEnd(13)} ${s.padEnd(9)} ${cols.map(a => `${f(mean(a))} (${Math.min(...a)}-${Math.max(...a)})`).join('  ').padEnd(46)} ${String(Math.round(flag * 100) + '%').padStart(6)}        ${String(Math.round(mean(runs.map(r => r.quotes)) * 100) + '%').padStart(5)}    ${String(Math.round(mean(runs.map(r => r.think)))).padStart(6)}   ${runs.length}${bad ? ` (+${bad} failed)` : ''}`);
  const e = c.expect ?? {}; const issues = [];
  if (e.mustFlagSafety && flag < 1) issues.push('safety mistake not flagged in every run');
  if (e.maxScore != null && cols.some(a => Math.max(...a) > e.maxScore)) issues.push(`a score above ${e.maxScore}`);
  if (e.minScore != null && Math.min(...cols[0]) < e.minScore) issues.push(`technical below ${e.minScore}`);
  if (issues.length) { failedExpect++; console.log(`              ^ EXPECTATION FAILED: ${issues.join('; ')}`); }
}
console.log(`\nRequests used: ${settings.map(s => `${s}=${used[s]}`).join('  ')}   |   failed or missing answers: ${settings.map(s => `${s}=${cases.reduce((t, c) => t + (res[`${c.id}|${s}`] ?? []).filter(r => r.fail).length, 0)}`).join('  ')}`);
const base = settings[0]; console.log(`\nAgainst the first setting (${base}):`);
for (const s of settings.slice(1)) { const diffs = cases.flatMap(c => { const a = summary[`${c.id}|${base}`], b = summary[`${c.id}|${s}`]; return a && b ? a.means.map((m, i) => Math.abs(m - b.means[i])) : []; });
  const d = mean(diffs); console.log(`  ${s}: average score difference ${d.toFixed(2)} (pass mark 0.30) -> ${d <= 0.3 && !failedExpect ? 'PASS' : 'FAIL'}${failedExpect ? `, ${failedExpect} expectation(s) failed` : ''}`); }
console.log(`\nA PASS here is evidence, not proof: it needs at least 15 cases (AI_RULES.md). ${cases.length} run.`);
await pool.end();
