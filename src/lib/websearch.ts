import { generate, type Task } from './ai';
import { q } from './db';

export type WebResult = { provider: string; text: string; sources: { title?: string; uri: string }[]; tried: string[] };
type Hit = { title?: string; url: string; text: string };

const T = () => AbortSignal.timeout(9000);
const fromHits = (hits: Hit[], lead?: string) => hits.length
  ? { text: [lead, ...hits.map(h => `${h.title ?? h.url}: ${h.text}`)].filter(Boolean).join('\n').slice(0, 3500), sources: hits.map(h => ({ title: h.title, uri: h.url })) } : null;

// Every service is optional: it is skipped if its key is not set. Order = priority.
// 'google-grounding' asks the AI model to search. Google does not allow that on free keys, and every try cost a request from the daily allowance, so it only runs if WEB_GROUNDING is set (paid keys).
const PROVIDERS: { name: string; key?: string; run: (q: string, key: string, task: Task) => Promise<{ text: string; sources: { title?: string; uri: string }[] } | null> }[] = [
  { name: 'google-grounding', key: process.env.WEB_GROUNDING, run: async (q, _k, task) => {
      const { text, raw: r } = await generate(task, { contents: `Using Google Search, give a short factual answer, quoting the exact regulation, code or figure and where it comes from: ${q}`, tools: [{ googleSearch: {} }] });
      const gm: any = r.candidates?.[0]?.groundingMetadata;
      const sources = ((gm?.groundingChunks ?? []) as any[]).map(c => ({ title: c.web?.title, uri: c.web?.uri })).filter(s => s.uri);
      return text && sources.length ? { text, sources } : null; } },
  { name: 'tavily', key: process.env.TAVILY_API_KEY, run: async (q, k) => {
      const r = await fetch('https://api.tavily.com/search', { method: 'POST', signal: T(), headers: { 'content-type': 'application/json', authorization: `Bearer ${k}` }, body: JSON.stringify({ query: q, max_results: 4, include_answer: true }) });
      if (!r.ok) throw new Error(String(r.status)); const j = await r.json();
      return fromHits((j.results ?? []).map((x: any) => ({ title: x.title, url: x.url, text: x.content })), j.answer); } },
  { name: 'exa', key: process.env.EXA_API_KEY, run: async (q, k) => {
      const r = await fetch('https://api.exa.ai/search', { method: 'POST', signal: T(), headers: { 'content-type': 'application/json', 'x-api-key': k }, body: JSON.stringify({ query: q, numResults: 4, contents: { text: { maxCharacters: 900 } } }) });
      if (!r.ok) throw new Error(String(r.status)); const j = await r.json();
      return fromHits((j.results ?? []).map((x: any) => ({ title: x.title, url: x.url, text: x.text ?? '' }))); } },
  { name: 'tinyfish', key: process.env.TINYFISH_API_KEY, run: async (q, k) => {
      const r = await fetch(`https://api.search.tinyfish.ai?query=${encodeURIComponent(q)}`, { signal: T(), headers: { 'X-API-Key': k } });
      if (!r.ok) throw new Error(String(r.status)); const j = await r.json();
      return fromHits((j.results ?? []).slice(0, 5).map((x: any) => ({ title: x.title, url: x.url, text: x.snippet ?? '' }))); } },
  { name: 'serper', key: process.env.SERPER_API_KEY, run: async (q, k) => {
      const r = await fetch('https://google.serper.dev/search', { method: 'POST', signal: T(), headers: { 'content-type': 'application/json', 'X-API-KEY': k }, body: JSON.stringify({ q, num: 5 }) });
      if (!r.ok) throw new Error(String(r.status)); const j = await r.json();
      return fromHits((j.organic ?? []).map((x: any) => ({ title: x.title, url: x.link, text: x.snippet ?? '' })), j.answerBox?.answer ?? j.answerBox?.snippet); } },
  { name: 'serpapi', key: process.env.SERPAPI_API_KEY, run: async (q, k) => {
      const r = await fetch(`https://serpapi.com/search.json?engine=google&num=5&q=${encodeURIComponent(q)}&api_key=${k}`, { signal: T() });
      if (!r.ok) throw new Error(String(r.status)); const j = await r.json();
      return fromHits((j.organic_results ?? []).map((x: any) => ({ title: x.title, url: x.link, text: x.snippet ?? '' })), j.answer_box?.answer ?? j.answer_box?.snippet); } },
];

// Every attempt on every service is logged (the AI usage page shows it next to each service's own balance). Logging must never break a search.
let ready: Promise<unknown> | null = null;
const ensure = () => (ready ??= q(`CREATE TABLE IF NOT EXISTS search_usage (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), provider text NOT NULL, task text, outcome text NOT NULL, ms int, error text)`).catch(() => { ready = null; }));
async function logSearch(provider: string, task: string, outcome: 'results' | 'none' | 'failed', t0: number, error?: string) {
  try { await ensure(); await q(`INSERT INTO search_usage(provider, task, outcome, ms, error) VALUES ($1,$2,$3,$4,$5)`, [provider, task, outcome, Date.now() - t0, error?.slice(0, 160) ?? null]); } catch { /* ignore */ }
}

// A service that just failed is skipped for 10 minutes (Google grounding is often switched off on free keys).
const downUntil = new Map<string, number>();

export async function webSearch(query: string, task: Task = 'exam_search'): Promise<WebResult | null> {
  const tried: string[] = [];
  for (const p of PROVIDERS) {
    if (!p.key) continue;
    if ((downUntil.get(p.name) ?? 0) > Date.now()) { tried.push(`${p.name}: skipped (recently failed)`); continue; }
    const t0 = Date.now();
    try {
      const r = await p.run(query, p.key ?? '', task);
      if (r) { tried.push(`${p.name}: ok`); await logSearch(p.name, task, 'results', t0); return { provider: p.name, ...r, tried }; }
      tried.push(`${p.name}: no results`); await logSearch(p.name, task, 'none', t0);
    } catch (e: any) { downUntil.set(p.name, Date.now() + 10 * 60 * 1000); tried.push(`${p.name}: failed (${String(e?.message ?? e).slice(0, 60)})`); await logSearch(p.name, task, 'failed', t0, String(e?.message ?? e)); }
  }
  return null;
}

export const configuredProviders = () => PROVIDERS.filter(p => p.key).map(p => p.name);
