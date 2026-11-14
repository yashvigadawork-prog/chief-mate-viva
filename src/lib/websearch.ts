import { withKeys, TEXT_MODEL } from './keys';

export type WebResult = { provider: string; text: string; sources: { title?: string; uri: string }[]; tried: string[] };
type Hit = { title?: string; url: string; text: string };

const T = () => AbortSignal.timeout(9000);
const fromHits = (hits: Hit[], lead?: string) => hits.length
  ? { text: [lead, ...hits.map(h => `${h.title ?? h.url}: ${h.text}`)].filter(Boolean).join('\n').slice(0, 3500), sources: hits.map(h => ({ title: h.title, uri: h.url })) } : null;

// Every service is optional: it is skipped if its key is not set. Order = priority.
const PROVIDERS: { name: string; key?: string; run: (q: string, key: string) => Promise<{ text: string; sources: { title?: string; uri: string }[] } | null> }[] = [
  { name: 'google-grounding', run: async q => {
      const r = await withKeys(ai => ai.models.generateContent({ model: TEXT_MODEL,
        contents: `Using Google Search, give a short factual answer, quoting the exact regulation, code or figure and where it comes from: ${q}`, config: { tools: [{ googleSearch: {} }], temperature: 0 } }));
      const gm: any = r.candidates?.[0]?.groundingMetadata;
      const sources = ((gm?.groundingChunks ?? []) as any[]).map(c => ({ title: c.web?.title, uri: c.web?.uri })).filter(s => s.uri);
      return r.text && sources.length ? { text: r.text, sources } : null; } },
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

// A service that just failed is skipped for 10 minutes (Google grounding is often switched off on free keys).
const downUntil = new Map<string, number>();

export async function webSearch(query: string): Promise<WebResult | null> {
  const tried: string[] = [];
  for (const p of PROVIDERS) {
    if (p.name !== 'google-grounding' && !p.key) continue;
    if ((downUntil.get(p.name) ?? 0) > Date.now()) { tried.push(`${p.name}: skipped (recently failed)`); continue; }
    try {
      const r = await p.run(query, p.key ?? '');
      if (r) { tried.push(`${p.name}: ok`); return { provider: p.name, ...r, tried }; }
      tried.push(`${p.name}: no results`);
    } catch (e: any) { downUntil.set(p.name, Date.now() + 10 * 60 * 1000); tried.push(`${p.name}: failed (${String(e?.message ?? e).slice(0, 60)})`); }
  }
  return null;
}

export const configuredProviders = () => PROVIDERS.filter(p => p.name === 'google-grounding' || p.key).map(p => p.name);
