import { q } from './db';
import { retrievePack } from './pack-search';
import { expandAcronyms } from './glossary';
import { assemblePack, checkPack, shouldRetryWithWeb } from './pack-rules';
import { packPrompt } from './pack-prompt';
import { autoApproveDecision } from './pack-approval';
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

// Writes one pack from the given sources (one request to the model, a second only if its reply was unusable), then runs the automatic checks on it.
// PACK_QUOTES=1 turns on the quote version (prompt + checks). It is OFF until the real-pack test has passed (AI_RULES.md rule 3), so deploying changes nothing about how packs are written.
export const packQuotesOn = () => process.env.PACK_QUOTES === '1';
export async function writePack(qu: any, srcs: Src[], quotes = packQuotesOn()) {
  const prompt = packPrompt(qu, srcs, quotes);
  let j: any = null;
  for (let a = 0; a < 2 && !j?.essential_points; a++)
    j = parse((await generate('hl_pack', { contents: prompt })).text);
  if (!j) throw new Error('The drafting step did not return a usable pack. Try again.');
  const pack = assemblePack(j, srcs, qu, quotes);
  return quotes ? { ...pack, checks: checkPack(pack, srcs) } : pack; // checks = what an automatic reviewer found wrong (empty list = nothing); stored with the pack
}

// AUTO_APPROVE_PACKS=1 (together with PACK_QUOTES=1) lets a pack with no SERIOUS flag be approved at once: approved_by='auto' when nothing was flagged, 'auto_minor' when only minor notes were. Off by default. Seriously flagged packs stay drafts.
// The owner can reject (un-approve) any pack at any time before the viva starts; after start the pack is frozen in the session (H-06).
export const autoApproveOn = () => process.env.AUTO_APPROVE_PACKS === '1' && packQuotesOn();
let approvalReady: Promise<unknown> | null = null;
export const ensureApprovalColumn = () => (approvalReady ??= q(`ALTER TABLE reference_packs ADD COLUMN IF NOT EXISTS approved_by text`).catch(() => { approvalReady = null; }));
export async function maybeAutoApprove(packId: number, questionId: number, pack: any, on = autoApproveOn()): Promise<boolean> {
  if (!on) return false;
  await ensureApprovalColumn();
  const [o] = await q<any>(`SELECT 1 AS x FROM reference_packs WHERE question_id=$1 AND status='approved' AND id<>$2 AND COALESCE(approved_by,'owner')='owner' LIMIT 1`, [questionId, packId]);
  const d = autoApproveDecision({ checks: pack.checks, insufficient: !!pack.insufficient, essentialCount: pack.essential_points?.length ?? 0, modelAnswerCount: pack.model_answer?.length ?? 0, ownerApprovedExists: !!o });
  if (!d.ok) return false;
  const done = await q(`UPDATE reference_packs SET status='approved', approved_at=now(), approved_by=$2 WHERE id=$1 AND status='draft' RETURNING id`, [packId, d.minor ? 'auto_minor' : 'auto']);
  return done.length > 0; // false if the owner rejected it in the meantime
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
  const autoApproved = await maybeAutoApprove(row.id, questionId, pack).catch(() => false); // a failure here just leaves the pack as a draft for the owner
  return { id: row.id as number, version: row.pack_version as number, pack, sources: srcs, autoApproved };
}
