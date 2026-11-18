import Link from 'next/link';
import { q } from '@/lib/db';
import { PageTitle } from '@/components/maritime';
import { Reveal } from '@/components/bits';
import { AiUsage } from '@/components/ai-usage';

export const dynamic = 'force-dynamic';

export default async function Sessions() {
  const rows = await q<any>(`SELECT s.id, s.mode, s.status, s.started_at, s.duration_min, s.completed_seq, s.is_test,
      (SELECT count(*) FROM session_questions WHERE session_id=s.id AND status='asked')::int AS asked,
      (SELECT avg(tech_mean)::float FROM session_questions WHERE session_id=s.id) AS avg,
      EXISTS (SELECT 1 FROM turns WHERE session_id=s.id AND role='candidate') AS answered
    FROM sessions s ORDER BY s.started_at DESC LIMIT 100`);
  return (
    <>
      <PageTitle eyebrow="History" title="Sessions" />
      <AiUsage />
      {!rows.length && <p className="rounded-xl border bg-white p-5 text-muted-foreground">No sessions yet.</p>}
      <div className="space-y-2">
        {rows.map((r: any, i: number) => (
          <Reveal key={r.id} delay={Math.min(i, 8) * 0.03}>
            <Link href={r.mode === 'human' ? `/human/${r.id}` : `/report/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white p-4 transition-colors hover:border-deep/60 hover:bg-accent/40">
              <div><p className="font-medium text-navy">{new Date(r.started_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}{r.is_test && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">test</span>}<span className="ml-2 rounded bg-accent px-1.5 py-0.5 text-xs">{r.mode === 'human' ? 'Human-led' : 'AI examiner'}</span></p>
                <p className="text-sm text-muted-foreground">{r.duration_min} min · {r.asked} question{r.asked === 1 ? '' : 's'} asked</p></div>
              <div className="text-right text-sm">
                {r.status === 'completed' ? <span className="font-serif text-xl text-deep">{r.avg == null ? '–' : r.avg.toFixed(1)}<span className="text-xs text-muted-foreground"> avg technical</span></span>
                  : r.status === 'abandoned' ? <span className="text-muted-foreground">No answers recorded</span>
                  : r.answered ? <span className="font-medium text-st-improving">Interrupted · tap to score</span> : <span className="text-muted-foreground">Not started</span>}</div>
            </Link></Reveal>))}
      </div>
    </>
  );
}
