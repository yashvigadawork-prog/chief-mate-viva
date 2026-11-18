import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { apiKeys, TEXT_MODEL } from '@/lib/keys';
import { lastPacificMidnight, nextPacificMidnight } from '@/lib/ai-errors';
import { OUTCOME_LABEL, bucketOf, countsTowardLimit, outcomeOf, purposeLabel, summarize, LIVE_TASK, type Row } from '@/lib/ai-usage';

export const dynamic = 'force-dynamic';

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
      key: i + 1, counted: used.find((r: any) => r.key_no === i + 1)?.n ?? 0,
      blockedUntil: state.find((s: any) => s.k === `block:${i + 1}:${TEXT_MODEL}` && s.until > now)?.until ?? null,
    }));
    const nowBox = { model: TEXT_MODEL, pausedUntil: pause?.until ?? null, pauseLevel: pause?.level ?? 0, lastWorkedAt: lastOk[0]?.at ?? null, limit, resetAt: nextPacificMidnight(now), keys };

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

    return NextResponse.json({ day, dayStart: from, now: nowBox, purposes: sum.purposes, live: sum.live, perKey, log, shown: log.length, rows: full.length });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message ?? e).slice(0, 200) }, { status: 500 });
  }
}
