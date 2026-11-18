// What the AI usage page shows for the search and data services: what each one is for, how to read its balance, and when to flag it. Pure (no network, no database) so it can be tested.
export type Level = 'ok' | 'watch' | 'action';
export type Account = { plan?: string; used?: number; limit?: number; remaining?: number; resets?: string };
export type Recent = { last: ('ok' | 'fail')[]; lastError?: string | null }; // newest first

// Order = the order the app tries them in. noApi: the service has no usage endpoint, so only the app's own count and any errors are shown.
export const SERVICES: { id: string; label: string; use: string; unit: string; noApi?: boolean; site: string }[] = [
  { id: 'tavily', label: 'Tavily', use: 'Web search, first choice', unit: 'credits', site: 'https://tavily.com' },
  { id: 'exa', label: 'Exa', use: 'Web search, second choice', unit: 'searches', noApi: true, site: 'https://exa.ai' },
  { id: 'tinyfish', label: 'TinyFish', use: 'Web search, third choice', unit: 'searches', noApi: true, site: 'https://www.tinyfish.ai' },
  { id: 'serper', label: 'Serper', use: 'Google results, fourth choice', unit: 'credits', site: 'https://serper.dev' },
  { id: 'serpapi', label: 'SerpApi', use: 'Google results, last choice', unit: 'searches', site: 'https://serpapi.com' },
  { id: 'hunter', label: 'Hunter', use: 'Finding email addresses (VOYAGE)', unit: 'credits', site: 'https://hunter.io' },
];

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
// Reads each service's own account answer into one shape. null = not the shape we know.
export function parseAccount(id: string, j: any): Account | null {
  try {
    if (id === 'tavily') { const a = j?.account; const used = num(a?.plan_usage), limit = num(a?.plan_limit); return used == null ? null : { plan: a.current_plan, used, limit, remaining: limit == null ? undefined : limit - used }; }
    if (id === 'serper') { const r = num(j?.balance); return r == null ? null : { remaining: r }; }
    if (id === 'serpapi') { const used = num(j?.this_month_usage); return used == null ? null : { plan: j.plan_name, used, limit: num(j.searches_per_month), remaining: num(j.total_searches_left), resets: j.plan_renewal_date }; }
    if (id === 'hunter') { const c = j?.data?.requests?.credits; return num(c?.used) == null ? null : { plan: j.data.plan_name, used: c.used, limit: num(c.available), remaining: num(c.remaining), resets: j.data.reset_date }; }
  } catch { /* fall through */ }
  return null;
}

const LIMITISH = /401|402|403|429|invalid|credit|quota|limit|payment|exceed|unauthor/i;
// Decides whether you need to do anything. action = act now, watch = keep an eye on it, ok = nothing to do.
export function flagFor(acct: Account | null, recent: Recent): { level: Level; why: string } {
  const lastThreeFailed = recent.last.length >= 3 && recent.last.slice(0, 3).every(x => x === 'fail');
  if (lastThreeFailed && LIMITISH.test(recent.lastError ?? '')) return { level: 'action', why: `The last 3 requests were refused (${(recent.lastError ?? '').slice(0, 60)}). Check the account or key.` };
  if (acct?.remaining != null) {
    if (acct.remaining <= 0) return { level: 'action', why: 'No credits left.' };
    if (acct.limit) {
      const f = acct.remaining / acct.limit;
      if (f <= 0.1) return { level: 'action', why: `Under 10% left (${round(acct.remaining)} of ${round(acct.limit)}).` };
      if (f <= 0.2) return { level: 'watch', why: `Under 20% left (${round(acct.remaining)} of ${round(acct.limit)}).` };
    } else { // balance only, no plan size to compare with
      if (acct.remaining <= 20) return { level: 'action', why: `Only ${round(acct.remaining)} credits left.` };
      if (acct.remaining <= 150) return { level: 'watch', why: `${round(acct.remaining)} credits left.` };
    }
  }
  if (lastThreeFailed) return { level: 'watch', why: 'The last 3 requests failed.' };
  return { level: 'ok', why: '' };
}
const round = (n: number) => Math.round(n * 10) / 10;
