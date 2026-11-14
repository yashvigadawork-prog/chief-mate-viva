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
    <PageTitle eyebrow="A person asks the questions" title="Human-led viva" />
    {rows.length > 0 && <section className="mb-10"><h2 className="mb-3 text-lg font-semibold">Your human-led sessions</h2><div className="space-y-2">
      {rows.map((r: any) => <Link key={r.id} href={`/human/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white p-4 transition-colors hover:border-deep/60 hover:bg-accent/40">
        <div><p className="font-medium text-navy">{new Date(r.started_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} · {r.candidate_name} with {r.examiner_name}</p><p className="text-sm text-muted-foreground">{r.n} questions · {r.arrangement === 'one' ? 'one device' : r.arrangement === 'two' ? 'two devices' : 'remote'}</p></div>
        <span className="text-sm">{r.status === 'completed' ? <span className="font-serif text-xl text-deep">{r.avg == null ? '–' : r.avg.toFixed(1)}<span className="text-xs text-muted-foreground"> avg technical</span></span> : <span className="font-medium text-st-improving">{r.phase === 'prepare' ? 'Preparing' : r.phase === 'review' ? 'Needs review and scoring' : 'In progress'}</span>}</span></Link>)}</div></section>}
    <HumanNew />
  </>);
}
