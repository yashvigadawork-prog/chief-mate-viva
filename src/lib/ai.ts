import { GoogleGenAI } from '@google/genai';
import { backoffMs, explain, isBusy, isQuota, istTime, lastPacificMidnight, nextPacificMidnight, retryDelayMs } from './ai-errors';
import { q } from './db';
import { apiKeys, TEXT_MODEL } from './keys';

// THE one door for every text-model call (rule 1 in AI_RULES.md; a test fails if code calls the model anywhere else).
// One model for all text work (Gemini 3.8 Flash). It tries the keys with the most room first, remembers in the database what Google refused
// (so every server instance agrees), makes ONE attempt when the model is overloaded, and logs the tokens every call used.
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
// 'pause:<model>'  = the model said "overloaded"; nobody tries it again until then (the wait doubles each time, see backoffMs).
// 'block:<n>:<model>' = key n is out of allowance (429); skipped until Google's retry time.
type State = { pause?: { until: number; level: number; updated: number }; blocks: Map<number, number>; used: Map<number, number> };
async function loadState(model: string): Promise<State> {
  const st: State = { blocks: new Map(), used: new Map() };
  try {
    await ensure();
    const [rows, used] = await Promise.all([
      q<any>(`SELECT k, (extract(epoch from until)*1000)::float8 AS until, level, (extract(epoch from updated)*1000)::float8 AS updated FROM ai_state WHERE k = $1 OR k LIKE $2`, [`pause:${model}`, `block:%:${model}`]),
      // Every attempt Google can count against the day, failed ones included (a 429 is not counted). Used to spread the load over the keys.
      q<any>(`SELECT key_no, count(*)::int AS n FROM ai_usage WHERE model=$1 AND at >= $2 AND key_no IS NOT NULL AND NOT (NOT ok AND error ~* '429|quota') GROUP BY 1`, [model, new Date(lastPacificMidnight())]),
    ]);
    for (const r of rows) { if (r.k.startsWith('pause:')) st.pause = { until: r.until, level: r.level, updated: r.updated }; else if (r.until > Date.now()) st.blocks.set(Number(r.k.split(':')[1]) - 1, r.until); }
    for (const r of used) st.used.set(r.key_no - 1, r.n);
  } catch { /* if the database is unreachable we simply try, as before */ }
  return st;
}
const setState = (k: string, ms: number, level = 0) => q(`INSERT INTO ai_state(k, until, level, updated) VALUES ($1, now() + ($2 || ' milliseconds')::interval, $3, now())
  ON CONFLICT (k) DO UPDATE SET until=EXCLUDED.until, level=EXCLUDED.level, updated=now()`, [k, String(Math.round(ms)), level]).catch(() => {});

// deadline (epoch ms): no attempt is started after it, so a request can never run past the platform time limit. Default: 2 minutes.
export async function generate(task: Task, o: { contents: string; tools?: any[]; sessionId?: string | null; deadline?: number }) {
  const keys = apiKeys(); if (!keys.length) throw new Error('No Gemini API key is set (GEMINI_API_KEY_1..5).');
  const model = modelFor(task), th = thinkingFor(task), stop = o.deadline ?? Date.now() + 120_000;
  const st = await loadState(model);

  // The model is overloaded and we are inside the wait: do not send anything (every request Google receives counts toward the day, even a failed one).
  if (st.pause && st.pause.until > Date.now())
    throw new AiWait(`${explain(['503'])} The next automatic try is at about ${istTime(st.pause.until)} IST.`, st.pause.until, 'busy');

  const open = [...keys.keys()].filter(i => (st.blocks.get(i) ?? 0) <= Date.now()).sort((a, b) => (st.used.get(a) ?? 0) - (st.used.get(b) ?? 0));
  if (!open.length) {
    const at = Math.min(...st.blocks.values()), daily = at - Date.now() > 30 * 60_000;
    throw new AiWait(`Google has paused every key ${daily ? '(the daily limit is used up)' : '(too many requests in a short time)'} until about ${istTime(at)} IST.`, at, 'quota');
  }

  const errs: string[] = [], waits: number[] = [];
  for (const i of open) {
    if (Date.now() > stop) break;
    const t0 = Date.now();
    try {
      // A call may use all the time that is left, never more: Google sometimes holds a request for a minute before answering.
      const ai = new GoogleGenAI({ apiKey: keys[i], httpOptions: { apiVersion: 'v1beta', timeout: Math.max(20_000, stop - Date.now()) } });
      const r = await ai.models.generateContent({ model, contents: o.contents, config: { ...(o.tools ? { tools: o.tools } : {}), ...(th ? { thinkingConfig: { thinkingLevel: th as any } } : {}) } });
      const u: any = r.usageMetadata ?? {};
      await logUsage({ task, model, keyNo: i + 1, sessionId: o.sessionId, input: u.promptTokenCount, cached: u.cachedContentTokenCount, thinking: u.thoughtsTokenCount, output: u.candidatesTokenCount, total: u.totalTokenCount, ms: Date.now() - t0 });
      if (st.pause) q(`DELETE FROM ai_state WHERE k = $1`, [`pause:${model}`]).catch(() => {}); // it answered: forget the overload
      return { text: r.text ?? '', raw: r, keyNo: i, model };
    } catch (e: any) {
      const msg = String(e?.message ?? e); errs.push(msg);
      // The note on the log row says in plain words what we did about it (the AI usage page shows it).
      let note: string | undefined = msg.match(/\w*Per(?:Day|Minute)\w*[\w-]*/)?.[0]; // which quota Google named; the 160-char error cuts it off
      if (isBusy(msg)) { // overload is about the model, not the key: stop here instead of repeating it on every key
        const level = st.pause && Date.now() - st.pause.updated < 30 * 60_000 ? st.pause.level + 1 : 0, ms = backoffMs(level) * (0.8 + Math.random() * 0.4), at = Date.now() + ms;
        await logUsage({ task, model, keyNo: i + 1, sessionId: o.sessionId, ms: Date.now() - t0, ok: false, error: msg.slice(0, 160), note: `paused ${Math.max(1, Math.round(ms / 60_000))} min, nothing sent until ${istTime(at)} IST` });
        await setState(`pause:${model}`, ms, level);
        throw new AiWait(`${explain([msg])} The next automatic try is at about ${istTime(at)} IST.`, at, 'busy');
      }
      if (isQuota(msg)) { // this key is out of allowance: remember it and move to the next key
        const ms = retryDelayMs(msg) || (/PerDay/i.test(msg) ? nextPacificMidnight() - Date.now() : 3_600_000);
        note = [note, `key blocked until ${istTime(Date.now() + ms)} IST`].filter(Boolean).join(' · ');
        waits.push(Date.now() + ms); await setState(`block:${i + 1}:${model}`, ms);
        const lim = /PerDay/i.test(msg) ? Number(msg.match(/limit: (\d+)/)?.[1]) : 0; // the daily limit, in Google's own words: shown on the AI usage page
        if (lim > 0) await setState(`limit:${model}`, 30 * 86_400_000, lim);
      }
      await logUsage({ task, model, keyNo: i + 1, sessionId: o.sessionId, ms: Date.now() - t0, ok: false, error: msg.slice(0, 160), note });
    }
  }
  if (errs.length && errs.every(isQuota)) throw new AiWait(explain(errs), Math.min(...waits), 'quota');
  throw new Error(explain(errs));
}
