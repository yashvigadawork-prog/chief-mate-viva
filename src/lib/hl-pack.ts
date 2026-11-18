import { q } from './db';
import { retrievePack } from './pack-search';
import { expandAcronyms } from './glossary';
import { shouldRetryWithWeb } from './pack-rules';
import { webSearch } from './websearch';
import { generate } from './ai';

type Src = { id: string; kind: 'material' | 'web'; label: string; text: string };
const parse = (t: string) => { const m = t.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } };

// A web result for the question. The question's own words (acronyms spelled out) are searched; the topic title is added only for very short questions, because a question
// filed under the wrong topic ("What is AHM?" under dangerous goods) was being searched with the wrong topic's words.
async function webSource(qu: any): Promise<Src | null> {
  const { text } = expandAcronyms(qu.text), short = (text.match(/[a-z]{3,}/gi) ?? []).length < 4;
  const web = await webSearch(`${text}${short ? ' ' + qu.topic_title : ''} Merchant Navy Chief Mate cargo`);
  return web ? { id: 'W1', kind: 'web', label: `Web (${web.provider}): ${web.sources.slice(0, 2).map(s => s.title || s.uri).join('; ')}`, text: web.text.slice(0, 2400) } : null;
}

// The sources for one question: study-material excerpts, plus a web result when the material is weak. A retry (Google was busy) reuses them for 30 minutes
// instead of searching again; they are deleted once the pack is saved, so "Draft a new version" always starts fresh.
let cacheReady: Promise<unknown> | null = null;
const ensureCache = () => (cacheReady ??= q(`CREATE TABLE IF NOT EXISTS hl_pack_cache (question_id int PRIMARY KEY, version int NOT NULL, srcs jsonb NOT NULL, at timestamptz NOT NULL DEFAULT now())`).catch(() => { cacheReady = null; }));
export async function gatherSources(qu: any): Promise<{ srcs: Src[]; cached: boolean }> {
  try { await ensureCache(); const [c] = await q<any>(`SELECT srcs FROM hl_pack_cache WHERE question_id=$1 AND version=$2 AND at > now() - interval '30 minutes'`, [qu.id, qu.version]); if (c) return { srcs: c.srcs, cached: true }; } catch { /* no cache: gather again */ }
  const srcs: Src[] = [];
  const r = await retrievePack(qu.text, qu.topic_title);
  r.excerpts.forEach((e, i) => srcs.push({ id: `M${i + 1}`, kind: 'material', label: `${e.doc} ${e.pages}`, text: e.text.slice(0, 1600) }));
  if (r.quality !== 'strong' || srcs.length < 3) { const w = await webSource(qu); if (w) srcs.push(w); }
  await q(`INSERT INTO hl_pack_cache(question_id, version, srcs, at) VALUES ($1,$2,$3,now()) ON CONFLICT (question_id) DO UPDATE SET version=EXCLUDED.version, srcs=EXCLUDED.srcs, at=now()`, [qu.id, qu.version, JSON.stringify(srcs)]).catch(() => {});
  return { srcs, cached: false };
}

// Only one draft per question at a time. Two taps, two tabs, or the one-click setup running beside a manual "Draft pack" used to draft the same question twice (two Google requests, two packs).
// The lock expires after 5 minutes, so a draft that was cut off never blocks the question for good.
let lockReady: Promise<unknown> | null = null;
const ensureLock = () => (lockReady ??= q(`CREATE TABLE IF NOT EXISTS hl_pack_lock (question_id int PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())`).catch(() => { lockReady = null; }));
export async function withDraftLock<T>(questionId: number, fn: () => Promise<T>): Promise<T | 'busy'> {
  await ensureLock();
  const got = await q(`INSERT INTO hl_pack_lock(question_id, at) VALUES ($1, now()) ON CONFLICT (question_id) DO UPDATE SET at=now() WHERE hl_pack_lock.at < now() - interval '5 minutes' RETURNING question_id`, [questionId]);
  if (!got.length) return 'busy';
  try { return await fn(); } finally { await q(`DELETE FROM hl_pack_lock WHERE question_id=$1`, [questionId]).catch(() => {}); }
}

// Writes one pack from the given sources (one request to the model, a second only if its reply was unusable).
async function writePack(qu: any, srcs: Src[]) {
  const notes = (qu.notes as string[]).length ? `\nUNVERIFIED notes written by past candidates (never a source for facts, only hints for follow-ups):\n- ${(qu.notes as string[]).join('\n- ')}` : '';
  const prompt = `You are preparing a PRIVATE reference pack so a non-expert friend can examine a Chief Mate (Function 2, cargo handling and stowage) oral candidate.
QUESTION (exact wording): ${qu.text}
SYLLABUS TOPIC: ${qu.topic_code} ${qu.topic_title}

SOURCES (the ONLY allowed basis for facts):
${srcs.map(s => `[${s.id}] ${s.label}\n${s.text}`).join('\n\n') || '(none)'}${notes}

Rules: use ONLY the sources above for every fact. Cite source ids in "src" for every item. Do not use your own memory for technical facts, numbers, regulation or code references. If the sources do not support something, leave it out; if they support almost nothing, set "insufficient": true and return few or no items. Write plainly so a non-expert can follow. Follow-ups must test a specific essential point (list its index in "targets", 0-based).
Reply with ONLY JSON:
{"insufficient":false,"model_answer":[{"text":"...","src":["M1"]}],"essential_points":[{"text":"...","src":["M1"]}],"regulations":[{"text":"regulation/code/convention and what it requires","src":["M2"]}],"technical_details":[{"text":"...","src":["M1"]}],"common_mistakes":[{"text":"...","src":["M1"]}],"follow_ups":[{"text":"...","targets":[0]}],"marking_guidance":{"technical":"what earns each score for technical accuracy and code citing","judgement":"what earns each score for practical judgement","safety":"what earns each score for safety and risk recognition"},"performance_indicators":["..."]}`;
  let j: any = null;
  for (let a = 0; a < 2 && !j?.essential_points; a++)
    j = parse((await generate('hl_pack', { contents: prompt })).text);
  if (!j) throw new Error('The drafting step did not return a usable pack. Try again.');
  const ids = new Set(srcs.map(s => s.id));
  const clean = (arr: any[]) => (arr ?? []).map(x => ({ text: String(x.text ?? '').trim(), src: (x.src ?? []).filter((s: string) => ids.has(s)) })).filter(x => x.text && x.src.length);
  const essential = clean(j.essential_points).map((x, i) => ({ id: `p${i + 1}`, ...x }));
  return {
    insufficient: !!j.insufficient || essential.length < 2,
    model_answer: clean(j.model_answer), essential_points: essential, regulations: clean(j.regulations),
    technical_details: clean(j.technical_details), common_mistakes: clean(j.common_mistakes),
    follow_ups: (j.follow_ups ?? []).map((f: any, i: number) => ({ id: `f${i + 1}`, text: String(f.text ?? '').trim(), targets: (f.targets ?? []).map((t: number) => essential[t]?.id).filter(Boolean) })).filter((f: any) => f.text && f.targets.length),
    marking_guidance: j.marking_guidance ?? {}, performance_indicators: (j.performance_indicators ?? []).map(String),
    question: qu.text, topic: `${qu.topic_code} ${qu.topic_title}`,
  };
}

// Drafts a private examiner reference pack. Everything must cite a source (study material excerpt or web result).
// Items without a valid source are removed, so nothing unsupported can reach an examiner.
export async function draftPack(questionId: number) {
  const [qu] = await q<any>(`SELECT qu.*, t.title AS topic_title, t.items FROM questions qu JOIN topics t ON t.code=qu.topic_code WHERE qu.id=$1`, [questionId]);
  if (!qu) throw new Error('Question not found');
  let { srcs } = await gatherSources(qu);
  let pack = await writePack(qu, srcs);
  // "Insufficient" with no web result in the sources: one more try with a web result added (at most one extra request, and never the same sources twice).
  if (shouldRetryWithWeb(pack, srcs)) { const w = await webSource(qu); if (w) { srcs = [...srcs, w]; pack = await writePack(qu, srcs); } }
  const [{ n }] = await q<{ n: number }>(`SELECT COALESCE(max(pack_version),0)+1 AS n FROM reference_packs WHERE question_id=$1`, [questionId]);
  const [row] = await q<any>(`INSERT INTO reference_packs(question_id,pack_version,question_version,pack,sources) VALUES ($1,$2,$3,$4,$5) RETURNING id, pack_version`,
    [questionId, n, qu.version, JSON.stringify(pack), JSON.stringify(srcs)]);
  q(`DELETE FROM hl_pack_cache WHERE question_id=$1`, [questionId]).catch(() => {});
  return { id: row.id as number, version: row.pack_version as number, pack, sources: srcs };
}
