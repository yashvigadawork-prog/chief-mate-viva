import Link from 'next/link';
import { q } from '@/lib/db';
import { PageTitle } from '@/components/maritime';
import { SetupForm } from '@/components/setup-form';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [[stats], open] = await Promise.all([
    q<any>(`SELECT (SELECT count(*) FROM sessions WHERE status='completed' AND NOT is_test)::int AS done,
                   (SELECT count(*) FROM topic_mastery WHERE status IN ('Weak','Improving'))::int AS repeatable,
                   (SELECT count(*) FROM questions WHERE active AND topic_code IS NOT NULL)::int AS bank`),
    q<any>(`SELECT s.id, s.started_at FROM sessions s WHERE s.status='in_progress' AND NOT s.is_test AND EXISTS (SELECT 1 FROM turns t WHERE t.session_id=s.id AND t.role='candidate') ORDER BY s.started_at DESC LIMIT 3`),
  ]);
  return (
    <>
      <PageTitle eyebrow="Function 2 · Cargo handling and stowage at management level" title="Prepare for the viva" />
      {open.length > 0 && (
        <div className="mb-6 rounded-xl border border-brass/40 bg-white p-4 text-sm">
          <p className="font-medium text-navy">An earlier session was interrupted. Its transcript is saved.</p>
          <div className="mt-2 flex flex-wrap gap-3">
            {open.map((s: any) => <Link key={s.id} className="text-deep underline underline-offset-4" href={`/report/${s.id}`}>Score the session from {new Date(s.started_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</Link>)}
          </div>
        </div>
      )}
      <SetupForm repeatable={stats.repeatable} done={stats.done} bank={stats.bank} />
    </>
  );
}
