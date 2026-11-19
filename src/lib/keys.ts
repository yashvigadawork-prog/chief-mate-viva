import { GoogleGenAI } from '@google/genai';

// Key 1 -> 2 -> 3 -> 4 -> 5 (whichever are set). Falls through on rate limits, temporary errors and bad keys.
// Note: keys from the SAME Google project share one quota, so a rate limit on key 1 will
// usually hit key 2 and 3 as well. The chain helps with bad keys and one-off failures.
// GEMINI_API_KEY_0 is the PAID key (no free-tier daily limit, answers when the free ones are overloaded). It is always last in the list, so it shows as "Key 6" on the AI usage page.
export const apiKeys = () =>
  [1, 2, 3, 4, 5, 0].map(n => process.env[`GEMINI_API_KEY_${n}`]).filter(Boolean) as string[];
export const paidIndex = () => (process.env.GEMINI_API_KEY_0 ? apiKeys().length - 1 : -1);

export async function withKeys<T>(fn: (ai: GoogleGenAI, keyNo: number) => Promise<T>, startAt = 0): Promise<T> {
  const keys = apiKeys();
  if (!keys.length) throw new Error('No Gemini API key is set (GEMINI_API_KEY_1..5).');
  const errors: string[] = [];
  for (let i = Math.min(startAt, keys.length - 1); i < keys.length; i++) {
    try { return await fn(new GoogleGenAI({ apiKey: keys[i], httpOptions: { apiVersion: 'v1beta' } }), i); }
    catch (e: any) { errors.push(`key ${i + 1}: ${String(e?.message ?? e).slice(0, 160)}`); }
  }
  throw new Error('All Gemini keys failed. ' + errors.join(' | '));
}

export const LIVE_MODEL = process.env.GEMINI_LIVE_MODEL || 'gemini-3.8-live';
// One model for all text work. GEMINI_MODEL overrides it (older GEMINI_TEXT_MODEL / GEMINI_EXAM_TEXT_MODEL values are ignored on purpose).
export const TEXT_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
// Used only when the main model is overloaded on every key. GEMINI_FALLBACK_MODEL="" turns it off.
export const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL ?? 'gemini-3.6-flash';
