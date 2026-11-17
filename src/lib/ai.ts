import { GoogleGenAI } from '@google/genai';
import { explain, isBusy } from './ai-errors';
import { q } from './db';
import { apiKeys, TEXT_MODEL } from './keys';

// THE one door for every text-model call (rule 1 in AI_RULES.md; a test fails if code calls the model anywhere else).
// It picks the model and thinking level per task, tries the keys in order, waits out Google's retry times, and logs the tokens every call used.
export type Task =
  | 'exam_score_question' | 'exam_score_session' | 'exam_search' | 'hl_pack' | 'hl_suggest' // judgement and facts for the exam: strong model
  | 'voyage_research' | 'voyage_search' | 'voyage_discover' | 'voyage_line';                  // VOYAGE: cheap model

// Exam work keeps the strong model (marking quality is not traded for tokens without a passing test, rule 3).
const EXAM_MODEL = () => process.env.GEMINI_EXAM_TEXT_MODEL || 'gemini-3.6-flash';
export const modelFor = (t: Task) => (t.startsWith('voyage_') ? TEXT_MODEL : EXAM_MODEL());
const LEVELS = ['minimal', 'low', 'medium', 'high'];
// Default is the model's own default. To try a lower level without code: set AI_THINKING_EXAM_SCORE_QUESTION=low (see AI_RULES.md before using it).
export const thinkingFor = (t: Task) => { const v = process.env[`AI_THINKING_${t.toUpperCase()}`]; return v && LEVELS.includes(v) ? v : undefined; };

// shortcut: per server instance only. A key that Google said to retry later is tried last until then. Upgrade to a database row if instances start disagreeing.
const cool = new Map<string, number>();
const retryMs = (e: any) => { try { const d = (JSON.parse(e.message).error?.details ?? []).find((x: any) => x.retryDelay)?.retryDelay; return d ? parseFloat(d) * 1000 : 0; } catch { return 0; } };

let ready: Promise<unknown> | null = null;
const ensure = () => (ready ??= q(`CREATE TABLE IF NOT EXISTS ai_usage (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), task text NOT NULL, model text, key_no int, session_id text,
  input int, cached int, thinking int, output int, total int, ms int, ok boolean NOT NULL DEFAULT true, error text, note text)`).catch(() => { ready = null; }));

export type Usage = { task: string; model?: string; keyNo?: number; sessionId?: string | null; input?: number; cached?: number; thinking?: number; output?: number; total?: number; ms?: number; ok?: boolean; error?: string; note?: string };
export async function logUsage(u: Usage) {
  try { await ensure(); await q(`INSERT INTO ai_usage(task,model,key_no,session_id,input,cached,thinking,output,total,ms,ok,error,note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [u.task, u.model ?? null, u.keyNo ?? null, u.sessionId ?? null, u.input ?? null, u.cached ?? null, u.thinking ?? null, u.output ?? null, u.total ?? null, u.ms ?? null, u.ok ?? true, u.error ?? null, u.note ?? null]); } catch { /* logging must never break a call */ }
}

// deadline (epoch ms): no new attempt or retry round is started after it, so a request can never run past the platform time limit. Default: 2 minutes.
export async function generate(task: Task, o: { contents: string; temperature?: number; tools?: any[]; sessionId?: string | null; deadline?: number }) {
  const keys = apiKeys(); if (!keys.length) throw new Error('No Gemini API key is set (GEMINI_API_KEY_1..3).');
  const model = modelFor(task), th = thinkingFor(task), stop = o.deadline ?? Date.now() + 120_000; let last: string[] = [];
  const hot = (i: number) => (cool.get(`${i}:${model}`) ?? 0) > Date.now();
  const order = [...keys.keys()].filter(i => !hot(i)).concat([...keys.keys()].filter(hot));
  // Google's "high demand" (503) is a temporary spike, not a quota. Wait a few seconds and go round the keys again, same model, so marking quality never changes.
  for (let round = 0; round < 3; round++) {
    last = [];
    for (const i of order) {
      if (Date.now() > stop) break;
      const t0 = Date.now();
      try {
        // A call may use all the time that is left, never more: Google sometimes holds a request for minutes before saying 503.
        const ai = new GoogleGenAI({ apiKey: keys[i], httpOptions: { apiVersion: 'v1beta', timeout: Math.max(20_000, stop - Date.now()) } });
        const r = await ai.models.generateContent({ model, contents: o.contents, config: { temperature: o.temperature, ...(o.tools ? { tools: o.tools } : {}), ...(th ? { thinkingConfig: { thinkingLevel: th as any } } : {}) } });
        const u: any = r.usageMetadata ?? {};
        await logUsage({ task, model, keyNo: i + 1, sessionId: o.sessionId, input: u.promptTokenCount, cached: u.cachedContentTokenCount, thinking: u.thoughtsTokenCount, output: u.candidatesTokenCount, total: u.totalTokenCount, ms: Date.now() - t0 });
        return { text: r.text ?? '', raw: r, keyNo: i, model };
      } catch (e: any) {
        const wait = retryMs(e); if (wait) cool.set(`${i}:${model}`, Date.now() + wait);
        const msg = String(e?.message ?? e); last.push(msg);
        await logUsage({ task, model, keyNo: i + 1, sessionId: o.sessionId, ms: Date.now() - t0, ok: false, error: msg.slice(0, 160) });
      }
    }
    const wait = 3000 * (round + 1);
    if (!(last.length === order.length && last.every(isBusy)) || round === 2 || Date.now() + wait + 10_000 > stop) break; // only repeat when every key said "busy" and there is time left
    await new Promise(r => setTimeout(r, wait));
  }
  throw new Error(explain(last));
}
