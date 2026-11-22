// The daily job: each day make about 6 answer guides, ahead of time, so "Ready to use" always has fresh ones. The schedule (GitHub) calls this up to 3 times a day; every call stops once today's target is reached.
// It only DRAFTS: approval is the same automatic check as everywhere else (hl-pack.ts). Pure rules are in daily-plan.ts.
import { q } from './db';
import { draftPack, withDraftLock } from './hl-pack';
import { AiWait } from './ai';
import { FAIL_MEMORY_DAYS } from './swap';
import { dailyTarget } from './daily-plan';
import { istTime } from './ai-errors';

let ready: Promise<unknown> | null = null;
const ensure = () => (ready ??= q(`CREATE TABLE IF NOT EXISTS daily_guides (id serial PRIMARY KEY, question_id int NOT NULL, made_at timestamptz NOT NULL DEFAULT now(), good boolean NOT NULL)`).catch(() => { ready = null; }));
const COUNT = (shift: number) => `SELECT count(*)::int AS attempts, (count(*) FILTER (WHERE good))::int AS good FROM daily_guides WHERE (made_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date - ${shift}`;

// Weak topics first, then the topics asked least; questions you supplied before generated ones. Skips questions that already have an approved guide, any guide made recently (including failed ones), or that were asked before.
const PICK = `SELECT qu.id FROM questions qu LEFT JOIN topic_mastery tm ON tm.topic_code=qu.topic_code
  WHERE qu.active AND qu.topic_code IS NOT NULL AND (qu.kind <> 'supplied' OR length(qu.text) >= 12) AND NOT (qu.id = ANY($1::int[]))
    AND NOT EXISTS (SELECT 1 FROM reference_packs p WHERE p.question_id=qu.id AND (p.status='approved' OR p.created_at > now() - ($2 || ' days')::interval))
    AND NOT EXISTS (SELECT 1 FROM session_questions sq JOIN sessions s ON s.id=sq.session_id WHERE sq.question_id=qu.id AND sq.status='asked' AND s.status='completed')
  ORDER BY (tm.status='Weak') DESC NULLS LAST, COALESCE(tm.times_asked,0), (qu.kind='supplied') DESC, random() LIMIT 1`;

export async function runDaily(draft: typeof draftPack = draftPack, budgetMs = 200_000) {
  await ensure(); const t0 = Date.now(), base = Number(process.env.DAILY_GUIDES) || 6;
  const [t] = await q<any>(COUNT(0)), [y] = await q<any>(COUNT(1));
  const target = dailyTarget(base, y.attempts ? y : null); let good: number = t.good, stopped = '', tried = 0; const skip: number[] = [], errors: string[] = [];
  while (good < target && tried < target * 2 && Date.now() - t0 < budgetMs) {  // bounded three ways: the target, the number of tries, and the time (the function may run 5 minutes)
    const [p] = await q<{ id: number }>(PICK, [skip, String(FAIL_MEMORY_DAYS)]); if (!p) { stopped = 'No suitable question is left.'; break; }
    skip.push(p.id); tried++;
    try {
      const r = await withDraftLock(p.id, () => draft(p.id)); if (r === 'busy') continue;
      const ok = !r.pack.insufficient && (r.pack as any).checks?.serious !== true; // "good" = usable (approved, or waiting with no serious flag)
      await q(`INSERT INTO daily_guides(question_id, good) VALUES ($1,$2)`, [p.id, ok]); if (ok) good++;
    } catch (e: any) {
      if (e instanceof AiWait) { stopped = `Google is busy until about ${istTime(e.retryAt)} IST.`; break; }
      errors.push(String(e.message).slice(0, 120));
    }
  }
  if (!stopped && good < target) stopped = Date.now() - t0 >= budgetMs ? 'Ran out of time.' : 'Reached the limit of tries.';
  return { target, before: t.good as number, now: good, stopped, errors };
}
