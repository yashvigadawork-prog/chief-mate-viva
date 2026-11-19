import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { apiKeys, FALLBACK_MODEL, paidIndex, TEXT_MODEL } from '@/lib/keys';
import { lastPacificMidnight, nextPacificMidnight } from '@/lib/ai-errors';
import { SERVICES, parseAccount, flagFor, type Account } from '@/lib/service-usage';
import { OUTCOME_LABEL, bucketOf, countsTowardLimit, outcomeOf, purposeLabel, summarize, LIVE_TASK, type Row } from '@/lib/ai-usage';

export const dynamic = 'force-dynamic';

// ---- search and data services: the service's own balance (read at most every 10 minutes; these calls cost nothing) plus the app's own request counts ----
const KEY: Record<string, string | undefined> = { tavily: process.env.TAVILY_API_KEY, exa: process.env.EXA_API_KEY, tinyfish: process.env.TINYFISH_API_KEY, serper: process.env.SERPER_API_KEY, serpapi: process.env.SERPAPI_API_KEY, hunter: process.env.HUNTER_API_KEY };
const ENDPOINT: Record<string, (k: string) => { url: string; headers?: Record<string, string> }> = {
  tavily: k => ({ url: 'https://api.tavily.com/usage', headers: { authorization: `Bearer ${k}` } }),
  serper: k => ({ url: 'https://google.serper.dev/account', headers: { 'X-API-KEY': k } }),
  serpapi: k => ({ url: `https://serpapi.com/account.json?api_key=${k}` }),
  hunter: k => ({ url: `https://api.hunter.io/v2/account?api_key=${k}` }),
};
const acctCache = new Map<string, { at: number; acct: Account | null; err?: string }>();
async function readAccount(id: string): Promise<{ acct: Account | null; err?: string }> {
  const hit = acctCache.get(id); if (hit && Date.now() - hit.at < (hit.acct ? 10 : 2) * 60_000) return hit;
  const k = KEY[id], ep = ENDPOINT[id]; if (!k || !ep) return { acct: null };
  let out: { at: number; acct: Account | null; err?: string };
  try {
    const { url, headers } = ep(k); const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    out = r.ok ? { at: Date.now(), acct: parseAccount(id, await r.json().catch(() => null)) } : { at: Date.now(), acct: null, err: `HTTP ${r.status}` };
  } catch (e: any) { out = { at: Date.now(), acct: null, err: String(e?.message ?? e).slice(0, 60) }; }
  acctCache.set(id, out); return out;
}
async function serviceStatus() {
  const [counts, recent] = await Promise.all([
    q<any>(`SELECT provider, count(*) FILTER (WHERE at >= date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')::int AS today, count(*)::int AS month, count(*) FILTER (WHERE outcome='failed')::int AS failed FROM search_usage WHERE at > now() - interval '30 days' GROUP BY 1`).catch(() => []),
    q<any>(`SELECT provider, outcome, error FROM search_usage WHERE at > now() - interval '3 days' ORDER BY at DESC LIMIT 400`).catch(() => []),
  ]);
  return Promise.all(SERVICES.map(async sv => {
    const configured = !!KEY[sv.id], c = counts.find((x: any) => x.provider === sv.id), rows = recent.filter((x: any) => x.provider === sv.id).slice(0, 3);
    const { acct, err } = configured ? await readAccount(sv.id) : { acct: null as Account | null, err: undefined };
    let flag = flagFor(acct, { last: rows.map((x: any) => (x.outcome === 'failed' ? 'fail' : 'ok')), lastError: rows.find((x: any) => x.outcome === 'failed')?.error });
    if (err && /401|403/.test(err)) flag = { level: 'action', why: 'The service rejected the key. Check it is still valid.' };
    return { ...sv, configured, account: acct, accountError: err ?? null, today: c?.today ?? 0, month: c?.month ?? 0, failed: c?.failed ?? 0, flag };
  }));
}

// Read-only: what the AI usage section on the Sessions page shows. Never calls Google, so it never uses any allowance.
// ?day=0 is the current Google day (it resets at midnight Pacific, about 1:30 pm IST), ?day=1 the one before.
// ?key= ?purpose= ?bucket=worked|overloaded|refused|error narrow the request log only; the totals always cover the whole day.
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const day = u.get('day') === '1' ? 1 : 0, now = Date.now(), startNow = lastPacificMidnight(now), from = startNow - day * 86_400_000, to = day ? startNow : now + 60_000;
  const nKeys = apiKeys().length;
  try {
    const [rows, used, state, lastOk] = await Promise.all([
      q<any>(`SELECT id, at, task, model, key_no, ok, error, note, input, thinking, output, ms FROM ai_usage WHERE at >= $1 AND at < $2 ORDER BY at DESC LIMIT 3000`, [new Date(from), new Date(to)]),
      q<any>(`SELECT key_no, count(*)::int AS n FROM ai_usage WHERE model=$1 AND at >= $2 AND key_no IS NOT NULL AND NOT (NOT ok AND error ~* '429|quota') GROUP BY 1`, [TEXT_MODEL, new Date(startNow)]),
      q<any>(`SELECT k, (extract(epoch from until)*1000)::float8 AS until, level FROM ai_state`).catch(() => []),
      q<any>(`SELECT at FROM ai_usage WHERE ok AND model=$1 ORDER BY at DESC LIMIT 1`, [TEXT_MODEL]),
    ]);

    // 1. Right now
    const pause = state.find((s: any) => s.k === `pause:${TEXT_MODEL}` && s.until > now);
    const limit = state.find((s: any) => s.k === `limit:${TEXT_MODEL}`)?.level ?? null;
    const keys = Array.from({ length: nKeys }, (_, i) => ({
      key: i + 1, paid: i === paidIndex(), counted: used.find((r: any) => r.key_no === i + 1)?.n ?? 0,
      blockedUntil: state.find((s: any) => s.k === `block:${i + 1}:${TEXT_MODEL}` && s.until > now)?.until ?? null,
    }));
    const nowBox = { model: TEXT_MODEL, pausedUntil: pause?.until ?? null, paidPausedUntil: state.find((s: any) => s.k === `pause:${TEXT_MODEL}:paid` && s.until > now)?.until ?? null, fallback: FALLBACK_MODEL || null, pauseLevel: pause?.level ?? 0, lastWorkedAt: lastOk[0]?.at ?? null, limit, resetAt: nextPacificMidnight(now), keys };

    // 2. The day, by purpose (all rows of the day) and by key
    const full: (Row & { id: number })[] = rows;
    const sum = summarize(full);
    const perKey: Record<string, number[]> = {};
    for (const r of full) {
      if (r.task === LIVE_TASK || !r.key_no || !countsTowardLimit(outcomeOf(r))) continue;
      const l = purposeLabel(r.task); (perKey[l] ??= Array(nKeys).fill(0))[r.key_no - 1]++;
    }

    // 3. The request log, filtered
    const fKey = Number(u.get('key')) || 0, fPurpose = u.get('purpose') ?? '', fBucket = u.get('bucket') ?? '';
    const log = full.filter(r => r.task !== LIVE_TASK).map(r => ({ r, o: outcomeOf(r) }))
      .filter(({ r, o }) => (!fKey || r.key_no === fKey) && (!fPurpose || purposeLabel(r.task) === fPurpose) && (!fBucket || bucketOf(o) === fBucket))
      .slice(0, 150).map(({ r, o }) => ({ id: r.id, at: r.at, key: r.key_no, purpose: purposeLabel(r.task), model: r.model, outcome: OUTCOME_LABEL[o], bucket: bucketOf(o), counts: countsTowardLimit(o),
        tokensIn: r.input ?? null, tokensOut: r.input == null ? null : (r.thinking ?? 0) + (r.output ?? 0), ms: r.ms ?? null, note: r.note ?? null, error: r.error ?? null }));

    const services = await serviceStatus();
    return NextResponse.json({ day, dayStart: from, now: nowBox, services, purposes: sum.purposes, live: sum.live, perKey, log, shown: log.length, rows: full.length });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message ?? e).slice(0, 200) }, { status: 500 });
  }
}
