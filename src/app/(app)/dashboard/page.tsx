import Link from 'next/link';
import { q } from '@/lib/db';
import { PageTitle, Wave } from '@/components/maritime';
import { CountUp, Reveal, StatusBadge } from '@/components/bits';
import { Sparkline, TrendChart } from '@/components/charts';

export const dynamic = 'force-dynamic';
const COLORS = ['#13518a', '#2f7f9e', '#a8864f', '#5b6f8c', '#7aa6c9'];

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const M = ['ai', 'human'].includes((await searchParams).mode ?? '') ? (await searchParams).mode! : 'all';
  const Q = (sql: string) => q<any>(sql, [M]);
  const cats = await q<any>(`SELECT key,tier,name FROM rubric_categories WHERE active ORDER BY tier,sort`);
  const [[tot], t1rows, t2rows, topics, events, [srch], cfg] = await Promise.all([
    Q(`SELECT count(*)::int n FROM sessions WHERE status='completed' AND NOT is_test AND ($1='all' OR mode=$1)`),
    Q(`SELECT s.completed_seq AS session, qs.category_key AS k, avg(qs.score)::float AS v FROM question_scores qs JOIN session_questions sq ON sq.id=qs.session_question_id JOIN sessions s ON s.id=sq.session_id
            WHERE s.status='completed' AND NOT s.is_test AND ($1='all' OR s.mode=$1) AND qs.score IS NOT NULL GROUP BY 1,2 ORDER BY 1`),
    Q(`SELECT s.completed_seq AS session, ss.category_key AS k, ss.score::float AS v FROM session_scores ss JOIN sessions s ON s.id=ss.session_id WHERE s.status='completed' AND NOT s.is_test AND ($1='all' OR s.mode=$1) AND ss.score IS NOT NULL ORDER BY 1`),
    Q(`SELECT t.code, t.title, COALESCE(p.title,'Off-syllabus') AS parent, tm.status, tm.streak, tm.times_asked,
              COALESCE((SELECT json_agg(x.score ORDER BY x.at) FROM (SELECT e.score::float, e.at FROM topic_events e JOIN sessions s ON s.id=e.session_id WHERE e.topic_code=t.code AND e.event='score' AND NOT s.is_test AND ($1='all' OR s.mode=$1) ORDER BY e.at DESC LIMIT 8) x),'[]') AS scores,
              (SELECT e.old_status FROM topic_events e JOIN sessions s ON s.id=e.session_id WHERE e.topic_code=t.code AND e.event IN ('status_change','decay') AND NOT s.is_test AND ($1='all' OR s.mode=$1) ORDER BY e.at DESC LIMIT 1) AS prev,
              (SELECT s.completed_seq FROM topic_events e JOIN sessions s ON s.id=e.session_id WHERE e.topic_code=t.code AND e.event IN ('status_change','decay') AND NOT s.is_test AND ($1='all' OR s.mode=$1) ORDER BY e.at DESC LIMIT 1) AS changed_in
            FROM topics t JOIN topic_mastery tm ON tm.topic_code=t.code LEFT JOIN topics p ON p.code=t.parent_code WHERE t.is_leaf ORDER BY t.sort`),
    q<any>(`SELECT 1`),
    q<any>(`SELECT count(*)::int AS n, count(*) FILTER (WHERE origin='live')::int AS live, count(*) FILTER (WHERE ts > now() - interval '30 days')::int AS recent FROM search_log l JOIN sessions s ON s.id=l.session_id WHERE NOT s.is_test`),
    q<any>(`SELECT value FROM app_config WHERE key='searchQuota'`),
  ]);
  void events;
  const cmp = await q<any>(`SELECT s.mode, count(DISTINCT s.id)::int AS sessions, avg(qs.score)::float AS t1 FROM sessions s LEFT JOIN session_questions sq ON sq.session_id=s.id LEFT JOIN question_scores qs ON qs.session_question_id=sq.id AND qs.score IS NOT NULL WHERE s.status='completed' AND NOT s.is_test GROUP BY s.mode`);
  const cmp2 = await q<any>(`SELECT s.mode, avg(ss.score)::float AS t2 FROM sessions s JOIN session_scores ss ON ss.session_id=s.id WHERE s.status='completed' AND NOT s.is_test AND ss.score IS NOT NULL GROUP BY s.mode`);
  const warnAt = cfg[0]?.value?.warnAt ?? 50;
  const series = (rows: any[], k: string) => rows.filter(r => r.k === k).map(r => ({ session: r.session, score: +r.v }));
  const latest = Math.max(0, ...topics.map((t: any) => t.changed_in ?? 0));
  const weak = topics.filter((t: any) => t.status === 'Weak' || t.status === 'Improving').sort((a: any, b: any) => (a.status === 'Weak' ? 0 : 1) - (b.status === 'Weak' ? 0 : 1) || (a.scores.at(-1) ?? 9) - (b.scores.at(-1) ?? 9));
  const improved = topics.filter((t: any) => t.changed_in && t.changed_in >= tot.n - 2 && ((t.prev === 'Weak' && t.status !== 'Weak') || (t.prev === 'Improving' && t.status === 'Strong')));
  const count = (s: string) => topics.filter((t: any) => t.status === s).length;
  let group = '';

  return (
    <>
      <PageTitle eyebrow="Real sessions only. Nothing here is sample data." title="Progress" />
      <div className="mb-6 flex flex-wrap items-center gap-2" role="group" aria-label="Examination mode">
        {[['all', 'All sessions'], ['human', 'Human-led'], ['ai', 'AI examiner']].map(([k, l]) => <Link key={k} href={k === 'all' ? '/dashboard' : `/dashboard?mode=${k}`} aria-current={M === k ? 'true' : undefined} className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${M === k ? 'border-navy bg-navy text-white' : 'bg-white hover:bg-accent'}`}>{l}</Link>)}
      </div>
      <Reveal className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Sessions completed', tot.n, 0], ['Topics Strong', count('Strong'), 0], ['Weak or Improving', count('Weak') + count('Improving'), 0], ['Live web searches used', srch.n, 0]].map(([l, v]) => (
          <div key={l as string} className="rounded-xl border bg-white p-4"><p className="text-xs uppercase tracking-wider text-muted-foreground">{l}</p><p className="mt-1 font-serif text-4xl text-navy"><CountUp value={v as number} decimals={0} /></p>
            {l === 'Live web searches used' && <p className={`mt-1 text-xs ${srch.n >= warnAt ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>{srch.n >= warnAt ? `At your warning level (${warnAt}). Check your Google AI Studio quota.` : `Warning at ${warnAt}. Each is a gap in your material.`}</p>}</div>))}
      </Reveal>

      {tot.n === 0 && <p className="mt-6 rounded-xl border bg-white p-5 text-muted-foreground">No scored sessions yet. Finish a session and its scores will appear here.</p>}

      {cmp.length > 1 && <section className="mt-10"><h2 className="text-2xl font-semibold text-navy">AI examiner and human-led compared</h2><Wave className="my-2" />
        <div className="grid gap-4 sm:grid-cols-2">{cmp.map((c: any) => <div key={c.mode} className="rounded-xl border bg-white p-4"><p className="text-sm font-semibold text-navy">{c.mode === 'human' ? 'Human-led' : 'AI examiner'} · {c.sessions} session{c.sessions === 1 ? '' : 's'}</p>
          <p className="mt-2 text-sm text-muted-foreground">Average technical score: <b className="text-foreground">{c.t1 == null ? 'n/a' : c.t1.toFixed(2)}</b> · Average whole-session score: <b className="text-foreground">{cmp2.find((x: any) => x.mode === c.mode)?.t2?.toFixed(2) ?? 'n/a'}</b></p></div>)}</div></section>}
      <section className="mt-10"><h2 className="text-2xl font-semibold text-navy">Per-question scores over sessions</h2><Wave className="my-2" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{cats.filter((c: any) => c.tier === 1).map((c: any, i: number) => <TrendChart key={c.key} title={c.name} data={series(t1rows, c.key)} color={COLORS[i]} />)}</div></section>
      <section className="mt-10"><h2 className="text-2xl font-semibold text-navy">Whole-session scores over sessions</h2><Wave className="my-2" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{cats.filter((c: any) => c.tier === 2).map((c: any, i: number) => <TrendChart key={c.key} title={c.name} data={series(t2rows, c.key)} color={COLORS[i % 5]} />)}</div></section>

      <section className="mt-10 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-st-weak/30 bg-white p-4"><h2 className="font-serif text-xl text-navy">Weakest topics now</h2>
          {weak.length ? <ol className="mt-2 space-y-1.5 text-sm">{weak.slice(0, 6).map((t: any) => <li key={t.code} className="flex items-center justify-between gap-2"><span><span className="font-medium">{t.code}</span> {t.title}</span><StatusBadge status={t.status} /></li>)}</ol> : <p className="mt-2 text-sm text-muted-foreground">None yet. Topics appear here once they are scored.</p>}</div>
        <div className="rounded-xl border bg-white p-4"><h2 className="font-serif text-xl text-navy">Recently improved</h2>
          {improved.length ? <ul className="mt-2 space-y-1.5 text-sm">{improved.map((t: any) => <li key={t.code} className="flex items-center justify-between gap-2"><span><span className="font-medium">{t.code}</span> {t.title}</span><StatusBadge status={t.status} from={t.prev} /></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">Nothing changed upward in the last 3 sessions.</p>}</div>
      </section>

      <section className="mt-10"><h2 className="text-2xl font-semibold text-navy">Topic mastery</h2><Wave className="my-2" />
        <p className="mb-3 text-sm text-muted-foreground">Strong = three scores of 4.0 or better in a row. A Strong topic not asked for 10 sessions drops back to Improving.</p>
        <div className="overflow-hidden rounded-xl border bg-white">
          {topics.map((t: any) => { const head = t.parent !== group ? (group = t.parent) : null; return (
            <div key={t.code}>
              {head && <div className="bg-muted/60 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-navy">{head}</div>}
              <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-t px-4 py-3 transition-colors hover:bg-accent/50 sm:grid-cols-[5.5rem_1fr_auto_6rem_auto]">
                {/* Phone: code + badge on row 1, title row 2, stats row 3. From sm up: one line, in DOM order. */}
                <span className="tnum order-1 text-sm font-semibold text-navy sm:order-none">{t.code}</span>
                <span className="order-3 col-span-2 min-w-0 text-sm sm:order-none sm:col-span-1">{t.title}</span>
                <span className="order-4 col-span-2 text-xs text-muted-foreground sm:order-none sm:col-span-1">{t.times_asked ? `${t.times_asked} asked${t.streak ? ` · streak ${t.streak}` : ''}` : 'never asked'}</span>
                <span className="hidden sm:block"><Sparkline scores={t.scores} /></span>
                <StatusBadge status={t.status} from={t.changed_in === latest && t.changed_in ? t.prev : undefined} className="order-2 justify-self-end sm:order-none" />
              </div></div>); })}
        </div></section>
    </>
  );
}
