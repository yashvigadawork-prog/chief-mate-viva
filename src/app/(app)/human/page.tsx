import Link from 'next/link';
import { q } from '@/lib/db';
import { PageTitle } from '@/components/maritime';
import { HumanNew } from '@/components/human-new';

export const dynamic = 'force-dynamic';

export default async function Human() {
  const rows = await q<any>(`SELECT s.id, s.status, s.started_at, s.duration_min, h.phase, h.arrangement, h.candidate_name, h.examiner_name,
    (SELECT count(*)::int FROM session_questions WHERE session_id=s.id) AS n, (SELECT avg(tech_mean)::float FROM session_questions WHERE session_id=s.id) AS avg
    FROM sessions s JOIN hl_sessions h ON h.session_id=s.id WHERE s.mode='human' ORDER BY s.started_at DESC LIMIT 20`);
  return (<>
    <PageTitle eyebrow="A person asks the questions" title="Start a human-led viva" />
    <HumanNew />
    {rows.length > 0 && <details className="mt-10 rounded-xl border bg-white"><summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 text-base font-semibold text-navy">Earlier vivas ({rows.length})<span className="text-sm font-normal text-muted-foreground">Tap to open</span></summary><div className="space-y-2 border-t p-3">
      {rows.map((r: any) => <Link key={r.id} href={`/human/${r.id}`} className="flex min-h-14 flex-wrap items-center justify-between gap-2 rounded-xl border bg-white p-4 transition-colors hover:border-deep/60 hover:bg-accent/40">
        <div><p className="font-medium text-navy">{new Date(r.started_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} · {r.candidate_name} with {r.examiner_name}</p><p className="text-sm text-muted-foreground">{r.n} questions · {r.arrangement === 'one' ? 'one device' : r.arrangement === 'two' ? 'two devices' : 'remote'}</p></div>
        <span className="text-sm">{r.status === 'completed' ? <span className="font-serif text-xl text-deep">{r.avg == null ? '–' : r.avg.toFixed(1)}<span className="text-xs text-muted-foreground"> avg technical</span></span> : <span className="font-medium text-st-improving">{r.phase === 'prepare' ? 'Continue setting up' : r.phase === 'review' ? 'Needs scoring' : 'In progress, continue'}</span>}</span></Link>)}</div></details>}
  </>);
}
