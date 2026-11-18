// Reuse of earlier web answers in the live exam: before searching, look for an answer saved from a very similar query. Pure (no database) so it can be tested.
// Strict on purpose: a wrong match would give the examiner a fact about a different regulation. A query must share at least 80% of its words with the earlier one,
// and one changed word in a short query ("Annex II" against "Annex III") is enough to fail that.
export const MAX_AGE_DAYS = 90;
export const MIN_SIMILARITY = 0.8;

const STOP = new Set(['the', 'a', 'an', 'of', 'for', 'and', 'in', 'on', 'to', 'is', 'are', 'what', 'how', 'does', 'do', 'with', 'by', 'at', 'as', 'or']);
export const words = (s: string) => [...new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => (w.length > 1 || /\d/.test(w)) && !STOP.has(w)))];

// Shared words divided by all distinct words (0 to 1). Queries with fewer than 3 meaningful words never match: too little to tell two questions apart.
export function similarity(a: string, b: string) {
  const A = new Set(words(a)), B = new Set(words(b)); if (A.size < 3 || B.size < 3) return 0;
  const shared = [...A].filter(w => B.has(w)).length; return shared / (A.size + B.size - shared);
}

export type Stored = { query: string; result: string | null; sources?: unknown; provider: string | null; ts: string | Date };
// The best earlier answer for this query, or null. Skips: answers older than 90 days, answers that were themselves reused (so the age never resets), and empty ones.
export function pickStored<T extends Stored>(query: string, rows: T[], now = Date.now()): (T & { similarity: number }) | null {
  let best: (T & { similarity: number }) | null = null;
  for (const r of rows) {
    if (!r.result || (r.provider ?? '').includes('(stored') || now - new Date(r.ts).getTime() > MAX_AGE_DAYS * 86_400_000) continue;
    const s = similarity(query, r.query); if (s < MIN_SIMILARITY) continue;
    if (!best || s > best.similarity || (s === best.similarity && new Date(r.ts) > new Date(best.ts))) best = { ...r, similarity: s };
  }
  return best;
}
