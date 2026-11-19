import { GoogleGenAI } from '@google/genai';
import { backoffMs, explain, isBusy, isQuota, istTime, lanesFor, lastPacificMidnight, nextPacificMidnight, pauseKey, retryDelayMs } from './ai-errors';
import { q } from './db';
import { apiKeys, FALLBACK_MODEL, paidIndex, TEXT_MODEL } from './keys';

// THE one door for every text-model call (rule 1 in AI_RULES.md; a test fails if code calls the model anywhere else).
// One main model for all text work (Gemini 3.8 Flash), with Gemini 3.6 Flash as a fallback only when 3.8 is overloaded or out of allowance on every key.
// Order: 3.8 on the free keys, 3.8 on the paid key (GEMINI_API_KEY_0), 3.6 on the free keys, 3.6 on the paid key. Each of those four "lanes" remembers its own pause in the database
// (so every server instance agrees), so an overloaded free tier never stops the paid key. One attempt per lane when overloaded; the tokens of every call are logged.
export type Task =
  | 'exam_score_question' | 'exam_score_session' | 'exam_search' | 'hl_pack' | 'hl_suggest' // judgement and facts for the exam
  | 'voyage_research' | 'voyage_search' | 'voyage_discover' | 'voyage_line';                  // VOYAGE

export const modelFor = (_t: Task) => TEXT_MODEL;
const LEVELS = ['low', 'medium', 'high']; // 3.8 Flash rejects "minimal"
// Default is the model's own default (medium). To try a lower level without code: set AI_THINKING_EXAM_SCORE_QUESTION=low (see AI_RULES.md before using it).
export const thinkingFor = (t: Task) => { const v = process.env[`AI_THINKING_${t.toUpperCase()}`]; return v && LEVELS.includes(v) ? v : undefined; };

// Google is busy (kind 'busy') or a key's allowance is used up (kind 'quota'). retryAt (epoch ms) is when it is worth trying again.
// Callers that can wait (marking) read retryAt; everything else shows the message.
export class AiWait extends Error {
  retryAt: number; kind: 'busy' | 'quota';
  constructor(msg: string, retryAt: number, kind: 'busy' | 'quota') { super(msg); this.name = 'AiWait'; this.retryAt = retryAt; this.kind = kind; }
}

let ready: Promise<unknown> | null = null;
const ensure = () => (ready ??= q(`CREATE TABLE IF NOT EXISTS ai_usage (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), task text NOT NULL, model text, key_no int, session_id text,
  input int, cached int, thinking int, output int, total int, ms int, ok boolean NOT NULL DEFAULT true, error text, note text)`)
  .then(() => q(`CREATE TABLE IF NOT EXISTS ai_state (k text PRIMARY KEY, until timestamptz NOT NULL, level int NOT NULL DEFAULT 0, updated timestamptz NOT NULL DEFAULT now())`))
  .catch(() => { ready = null; }));

export type Usage = { task: string; model?: string; keyNo?: number; sessionId?: string | null; input?: number; cached?: number; thinking?: number; output?: number; total?: number; ms?: number; ok?: boolean; error?: string; note?: string };
export async function logUsage(u: Usage) {
  try { await ensure(); await q(`INSERT INTO ai_usage(task,model,key_no,session_id,input,cached,thinking,output,total,ms,ok,error,note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [u.task, u.model ?? null, u.keyNo ?? null, u.sessionId ?? null, u.input ?? null, u.cached ?? null, u.thinking ?? null, u.output ?? null, u.total ?? null, u.ms ?? null, u.ok ?? true, u.error ?? null, u.note ?? null]); } catch { /* logging must never break a call */ }
}

// ---- what Google told us, remembered in the database ----
// 'pause:<model>' (free keys) and 'pause:<model>:paid' = that lane said "overloaded"; nobody tries it again until then (the wait doubles each time, see backoffMs).
// 'block:<n>:<model>' = key n is out of allowance (429) for that model; skipped until Google's retry time.
type State = { pauses: Map<string, { until: number; level: number; updated: number }>; blocks: Map<string, number>; used: Map<string, number> }; // blocks/used are keyed "model|keyIndex"
async function loadState(models: string[]): Promise<State> {
  const st: State = { pauses: new Map(), blocks: new Map(), used: new Map() };
  try {
    await ensure();
    const [rows, used] = await Promise.all([
      q<any>(`SELECT k, (extract(epoch from until)*1000)::float8 AS until, level, (extract(epoch from updated)*1000)::float8 AS updated FROM ai_state WHERE k LIKE 'pause:%' OR k LIKE 'block:%'`),
      // Every attempt Google can count against the day, failed ones included (a 429 is not counted). Used to spread the load over the free keys.
      q<any>(`SELECT model, key_no, count(*)::int AS n FROM ai_usage WHERE model = ANY($1) AND at >= $2 AND key_no IS NOT NULL AND NOT (NOT ok AND error ~* '429|quota') GROUP BY 1, 2`, [models, new Date(lastPacificMidnight())]),
    ]);
    for (const r of rows) {
      if (r.k.startsWith('pause:')) st.pauses.set(r.k, { until: r.until, level: r.level, updated: r.updated });
      else { const m = r.k.match(/^block:(\d+):(.+)$/); if (m && r.until > Date.now()) st.blocks.set(`${m[2]}|${Number(m[1]) - 1}`, r.until); }
    }
    for (const r of used) st.used.set(`${r.model}|${r.key_no - 1}`, r.n);
  } catch { /* if the database is unreachable we simply try, as before */ }
  return st;
}
const setState = (k: string, ms: number, level = 0) => q(`INSERT INTO ai_state(k, until, level, updated) VALUES ($1, now() + ($2 || ' milliseconds')::interval, $3, now())
  ON CONFLICT (k) DO UPDATE SET until=EXCLUDED.until, level=EXCLUDED.level, updated=now()`, [k, String(Math.round(ms)), level]).catch(() => {});

// Test hook: the scratch checks replace this to answer without calling Google. Nothing else uses it.
export const client = { make: (apiKey: string, timeout: number) => new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta', timeout } }) };

// deadline (epoch ms): no attempt is started after it, so a request can never run past the platform time limit. Default: 2 minutes.
export async function generate(task: Task, o: { contents: string; tools?: any[]; sessionId?: string | null; deadline?: number }) {
  const keys = apiKeys(); if (!keys.length) throw new Error('No Gemini API key is set (GEMINI_API_KEY_1..5).');
  const model = modelFor(task), th = thinkingFor(task), stop = o.deadline ?? Date.now() + 120_000;
  const paid = paidIndex(), lanes = lanesFor(model, FALLBACK_MODEL, paid >= 0), free = [...keys.keys()].filter(i => i !== paid);
  const st = await loadState([...new Set(lanes.map(l => l.model))]);
  const hard: string[] = [], retries: number[] = []; let busy = false;

  for (const [n, lane] of lanes.entries()) {
    // A lane that is paused (overloaded) or fully blocked (out of allowance) is skipped without sending anything: every request Google receives counts toward the day, even a failed one.
    const pause = st.pauses.get(pauseKey(lane));
    if (pause && pause.until > Date.now()) { busy = true; retries.push(pause.until); continue; }
    const all = lane.paid ? [paid] : free, open = all.filter(i => (st.blocks.get(`${lane.model}|${i}`) ?? 0) <= Date.now())
      .sort((a, b) => (st.used.get(`${lane.model}|${a}`) ?? 0) - (st.used.get(`${lane.model}|${b}`) ?? 0));
    if (!open.length) { retries.push(Math.min(...all.map(i => st.blocks.get(`${lane.model}|${i}`) ?? Infinity))); continue; }
    const last = n === lanes.length - 1;
    for (const i of open) {
      if (Date.now() > stop) break;
      const t0 = Date.now();
      try {
        // A call may use all the time that is left, never more. When another lane could still answer, one attempt waits at most 45 s (Google sometimes holds a request for a minute or two).
        const ai = client.make(keys[i], Math.max(20_000, Math.min(stop - Date.now(), last ? Infinity : 45_000)));
        const r = await ai.models.generateContent({ model: lane.model, contents: o.contents, config: { ...(o.tools ? { tools: o.tools } : {}), ...(th ? { thinkingConfig: { thinkingLevel: th as any } } : {}) } });
        const u: any = r.usageMetadata ?? {};
        await logUsage({ task, model: lane.model, keyNo: i + 1, sessionId: o.sessionId, input: u.promptTokenCount, cached: u.cachedContentTokenCount, thinking: u.thoughtsTokenCount, output: u.candidatesTokenCount, total: u.totalTokenCount, ms: Date.now() - t0 });
        if (pause) q(`DELETE FROM ai_state WHERE k = $1`, [pauseKey(lane)]).catch(() => {}); // it answered: forget the overload
        return { text: r.text ?? '', raw: r, keyNo: i, model: lane.model };
      } catch (e: any) {
        const msg = String(e?.message ?? e);
        // The note on the log row says in plain words what we did about it (the AI usage page shows it).
        let note: string | undefined = msg.match(/\w*Per(?:Day|Minute)\w*[\w-]*/)?.[0]; // which quota Google named; the 160-char error cuts it off
        if (isBusy(msg)) { // overload is about the lane, not the key: stop here instead of repeating it on every key
          const level = pause && Date.now() - pause.updated < 30 * 60_000 ? pause.level + 1 : 0, ms = backoffMs(level) * (0.8 + Math.random() * 0.4), at = Date.now() + ms;
          await logUsage({ task, model: lane.model, keyNo: i + 1, sessionId: o.sessionId, ms: Date.now() - t0, ok: false, error: msg.slice(0, 160), note: `${lane.paid ? 'paid key' : 'free keys'} paused ${Math.max(1, Math.round(ms / 60_000))} min, nothing sent there until ${istTime(at)} IST` });
          await setState(pauseKey(lane), ms, level);
          busy = true; retries.push(at); break;
        }
        if (isQuota(msg)) { // this key is out of allowance: remember it and move to the next key
          const ms = retryDelayMs(msg) || (/PerDay/i.test(msg) ? nextPacificMidnight() - Date.now() : 3_600_000);
          note = [note, `key blocked until ${istTime(Date.now() + ms)} IST`].filter(Boolean).join(' · ');
          retries.push(Date.now() + ms); await setState(`block:${i + 1}:${lane.model}`, ms);
          const lim = lane.model === model && /PerDay/i.test(msg) ? Number(msg.match(/limit: (\d+)/)?.[1]) : 0; // the daily limit, in Google's own words: shown on the AI usage page
          if (lim > 0) await setState(`limit:${model}`, 30 * 86_400_000, lim);
        } else if (lane.model === model) hard.push(msg); // a bad key or request; trouble with the fallback model alone is only logged
        await logUsage({ task, model: lane.model, keyNo: i + 1, sessionId: o.sessionId, ms: Date.now() - t0, ok: false, error: msg.slice(0, 160), note });
      }
    }
  }
  if (hard.length && !busy) throw new Error(explain(hard));
  if (retries.length) {
    const at = Math.min(...retries.filter(isFinite));
    if (busy) throw new AiWait(`${explain(['503'])} The next automatic try is at about ${istTime(at)} IST.`, at, 'busy');
    throw new AiWait(`Google has paused every key ${at - Date.now() > 30 * 60_000 ? '(the daily limit is used up)' : '(too many requests in a short time)'} until about ${istTime(at)} IST.`, at, 'quota');
  }
  throw new Error('The AI service did not answer in time. Try again.');
}
