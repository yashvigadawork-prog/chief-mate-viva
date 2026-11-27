import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { q } from '@/lib/db';
import { PageTitle, Wave } from '@/components/maritime';
import { CountUp, Reveal, ScoreBar, StatusBadge } from '@/components/bits';
import { ScoreRunner } from '@/components/score-runner';
import { AlertTriangle, Globe } from 'lucide-react';

export const dynamic = 'force-dynamic';

const when = (d: string) => new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export default async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [s] = await q<any>(`SELECT * FROM sessions WHERE id=$1`, [id]);
  if (!s) notFound();
  if (s.mode === 'human') redirect(`/human/${id}`);
  if (s.status === 'in_progress') return <><PageTitle eyebrow="Session report" title="Marking" /><ScoreRunner id={id} /></>;
  if (s.status === 'abandoned') return <><PageTitle eyebrow="Session report" title="No answers recorded" /><p className="text-muted-foreground">The exam ended before you gave an answer, so there is nothing to mark and nothing was added to your progress. <Link className="text-deep underline" href="/">Start again</Link>.</p></>;

  const cats = await q<any>(`SELECT key,tier,name FROM rubric_categories WHERE active ORDER BY tier,sort`);
  const t1 = cats.filter(c => c.tier === 1), t2 = cats.filter(c => c.tier === 2);
  const sqs = await q<any>(`SELECT sq.*, qu.text AS qtext, qu.kind, qu.source_ref, t.title AS topic_title FROM session_questions sq JOIN questions qu ON qu.id=sq.question_id JOIN topics t ON t.code=sq.topic_code WHERE sq.session_id=$1 AND sq.status='asked' ORDER BY sq.ord`, [id]);
  const scores = await q<any>(`SELECT qs.* FROM question_scores qs JOIN session_questions sq ON sq.id=qs.session_question_id WHERE sq.session_id=$1`, [id]);
  const turns = await q<any>(`SELECT * FROM turns WHERE session_id=$1 ORDER BY client_seq`, [id]);
  const sscores = await q<any>(`SELECT * FROM session_scores WHERE session_id=$1`, [id]);
  const searches = await q<any>(`SELECT * FROM search_log WHERE session_id=$1 ORDER BY ts`, [id]);
  const titles = Object.fromEntries((await q<any>(`SELECT code,title FROM topics`)).map(t => [t.code, t.title]));
  const sum = s.summary ?? {};
  const topicList = (codes: string[] = []) => codes.length ? codes.map(c => `${c} ${titles[c] ?? ''}`) : [];

  return (
    <>
      <PageTitle eyebrow={`Session ${s.completed_seq} · ${when(s.started_at)}`} title="Session report">
        <p className="text-sm text-muted-foreground">{s.duration_min} min · {s.new_ratio}% new / {100 - s.new_ratio}% repeat · {s.nudge_used} correction nudge used{s.is_test ? ' · TEST SESSION' : ''}</p>
      </PageTitle>

      <Reveal className="grid gap-4 md:grid-cols-2">
        {([['Reinforced this session', sum.reinforced], ['Still needing work', sum.needsWork], ['Newly Strong', sum.newlyStrong], ['Could not be assessed reliably', sum.notAssessed], ['Decayed from Strong (not asked for 10 sessions)', sum.decayed]] as [string, string[]][])
          .filter(([, v]) => v?.length).map(([label, v]) => (
          <div key={label} className="rounded-xl border bg-white p-4"><h3 className="text-sm font-semibold text-navy">{label}</h3>
            <ul className="mt-2 space-y-1 text-sm text-muted-foreground">{topicList(v).map((t, i) => <li key={i}>{t}</li>)}</ul></div>))}
        {sum.gaps?.length > 0 && <div className="rounded-xl border bg-white p-4"><h3 className="text-sm font-semibold text-navy">Technical gaps exposed</h3><ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-muted-foreground">{sum.gaps.map((g: any, i: number) => <li key={i}><span className="font-medium text-foreground">{g.code}</span> {g.text}</li>)}</ul></div>}
        {sum.safety?.length > 0 && <div className="rounded-xl border border-destructive/40 bg-white p-4"><h3 className="flex items-center gap-2 text-sm font-semibold text-destructive"><AlertTriangle className="size-4" />Safety-related mistakes</h3><ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-muted-foreground">{sum.safety.map((g: any, i: number) => <li key={i}><span className="font-medium text-foreground">{g.code}</span> {g.text}</li>)}</ul></div>}
      </Reveal>

      <section className="mt-10"><h2 className="text-2xl font-semibold text-navy">How you came across</h2><Wave className="my-2" />
        <p className="mb-4 text-sm text-muted-foreground">Scored once for the whole session. Based on the transcript and timings only, so tone of voice is not judged.</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {t2.map((c, i) => { const v = sscores.find((x: any) => x.category_key === c.key); return (
            <Reveal key={c.key} delay={i * 0.05} className="rounded-xl border bg-white p-4">
              <div className="flex items-baseline justify-between gap-2"><h3 className="text-sm font-semibold text-navy">{c.name}</h3><span className="font-serif text-3xl text-deep"><CountUp value={v?.score ?? null} decimals={0} /><span className="text-base text-muted-foreground">/5</span></span></div>
              <div className="mt-2"><ScoreBar score={v?.score ?? null} /></div>
              <p className="mt-3 text-sm text-muted-foreground">{v?.explanation ?? 'Not scored.'}</p>
              {v?.evidence?.length > 0 && <ul className="mt-2 space-y-1 border-l-2 border-brass/50 pl-3 text-xs italic text-muted-foreground">{v.evidence.map((e: string, k: number) => <li key={k}>“{e}”</li>)}</ul>}
            </Reveal>); })}
        </div>
      </section>

      <section className="mt-10"><h2 className="text-2xl font-semibold text-navy">Question by question</h2><Wave className="my-2" />
        <div className="space-y-6">
          {sqs.map((sq: any) => {
            const my = scores.filter((x: any) => x.session_question_id === sq.id);
            const mine = turns.filter((t: any) => t.session_question_id === sq.id);
            const used = searches.filter((x: any) => x.session_question_id === sq.id);
            const got = used.filter((x: any) => x.result);
            const web = sq.basis === 'web' || sq.basis === 'mixed' || got.length > 0;
            let fu = 0;
            return (
              <Reveal key={sq.id} className="rounded-xl border bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><p className="text-xs font-medium uppercase tracking-wider text-brass">Question {sq.ord} · {sq.topic_code}</p>
                    <h3 className="mt-1 text-lg font-semibold text-navy">{sq.topic_title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{sq.kind === 'supplied' ? 'Real surveyor/captain question' : 'Built from the syllabus'} · asked {sq.times_asked_before} time{sq.times_asked_before === 1 ? '' : 's'} before{sq.is_repeat ? ' · repeat' : ''}</p></div>
                  <div className="text-right"><div className="font-serif text-3xl text-deep"><CountUp value={sq.tech_mean == null ? null : +sq.tech_mean} /><span className="text-base text-muted-foreground">/5</span></div><p className="text-xs text-muted-foreground">technical average</p></div>
                </div>
                {sq.mastery_change && <p className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span className="font-medium">{sq.topic_code} {sq.topic_title}:</span><StatusBadge status={sq.mastery_change.to} from={sq.mastery_change.from} /><span className="text-muted-foreground">({sq.mastery_change.from} → {sq.mastery_change.to})</span></p>}
                {web && <p className="mt-3 flex items-center gap-2 rounded-lg bg-[#fff6e0] px-3 py-2 text-sm font-medium text-[#7a5a14]"><Globe className="size-4 shrink-0" />Sourced from web — verify this yourself.</p>}
                {used.length > 0 && got.length === 0 && <p className="mt-3 rounded-lg bg-[#eef1f5] px-3 py-2 text-sm">The examiner tried a web search for this question but no search service was available, so nothing outside your study material was used.</p>}
                {sq.basis === 'insufficient' && <p className="mt-3 flex items-center gap-2 rounded-lg bg-[#eef1f5] px-3 py-2 text-sm"><AlertTriangle className="size-4 shrink-0" />Could not be assessed reliably: the study material did not cover this and no web basis was established. It does not count towards mastery.</p>}
                {sq.material_quality !== 'strong' && sq.basis !== 'insufficient' && <p className="mt-2 text-xs text-muted-foreground">Study-material coverage for this question: {sq.material_quality === 'none' ? 'none found' : 'thin'}.</p>}
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {t1.map(c => { const sc = my.find((x: any) => x.category_key === c.key); return (
                    <div key={c.key} className="rounded-lg bg-muted/50 p-3"><div className="flex items-baseline justify-between"><span className="text-xs font-medium text-navy">{c.name}</span><span className="font-serif text-xl text-deep">{sc?.score ?? '–'}</span></div>
                      <div className="mt-1"><ScoreBar score={sc?.score ?? null} /></div>
                      <p className="mt-2 text-xs text-muted-foreground">{sc?.explanation}</p>
                      {sc?.evidence?.length > 0 && <ul className="mt-1 space-y-1 border-l-2 border-brass/50 pl-2 text-[11px] italic text-muted-foreground">{sc.evidence.map((e: string, k: number) => <li key={k}>“{e}”</li>)}</ul>}</div>); })}
                </div>
                {(sq.gaps?.length > 0 || sq.safety_errors?.length > 0) && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{[...sq.gaps, ...sq.safety_errors.map((x: string) => `Safety: ${x}`)].map((g: string, i: number) => <li key={i}>{g}</li>)}</ul>}
                {sq.guide && <details className="mt-4 rounded-lg border">
                  <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium text-navy">Model answer</summary>
                  <div className="space-y-2 border-t p-3 text-sm"><p><b>Model answer:</b> {sq.guide.model_answer}</p>
                    {sq.guide.essential_points.length > 0 && <ul className="ml-4 list-disc space-y-1">{sq.guide.essential_points.map((p: any, i: number) => <li key={i}>{p.shown ? '✓ shown' : '✗ not shown'}: {p.text}{p.evidence && <span className="block text-xs italic text-muted-foreground">you said: “{p.evidence}”</span>}</li>)}</ul>}
                    {sq.guide.references.length > 0 && <p><b>References:</b> {sq.guide.references.join(' · ')}</p>}
                    <p className="text-xs text-muted-foreground">Written from your study material{web ? ' and the web results the examiner fetched' : ''}, only for review. The examiner never saw it.</p></div>
                </details>}
                <details className="mt-4 rounded-lg border" open>
                  <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium text-navy">Full question and answer sequence</summary>
                  <div className="space-y-2 border-t p-3 text-sm">
                    {mine.map((t: any) => { const label = t.role === 'candidate' ? 'You' : t.kind === 'main' ? 'Main question' : t.kind === 'nudge' ? 'Correction nudge' : `Follow-up ${++fu}`;
                      return <p key={t.id} className={t.role === 'candidate' ? 'rounded-lg bg-accent/60 p-2.5' : 'p-1'}><span className="mr-2 text-[11px] font-semibold uppercase tracking-wider text-brass">{label}</span>{t.text}</p>; })}
                    {!mine.length && <p className="text-muted-foreground">No transcript was recorded for this question.</p>}
                  </div>
                </details>
              </Reveal>);
          })}
        </div>
      </section>

      {searches.length > 0 && <section className="mt-10"><h2 className="text-2xl font-semibold text-navy">Live web searches this session</h2><Wave className="my-2" />
        <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-sm"><thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Question</th><th className="p-3">Searched for</th><th className="p-3">By</th><th className="p-3">Sources</th></tr></thead>
          <tbody>{searches.map((x: any) => <tr key={x.id} className="border-t align-top"><td className="p-3">{sqs.find((s: any) => s.id === x.session_question_id)?.ord ?? '–'}</td><td className="p-3">{x.query}</td><td className="p-3">{x.provider === 'none' ? 'Examiner, live (no search available)' : `Examiner, live via ${x.provider}`}</td>
            <td className="p-3 text-xs">{(x.sources ?? []).slice(0, 3).map((u: any, i: number) => <a key={i} className="block truncate text-deep underline" href={u.uri} target="_blank" rel="noreferrer">{u.title || u.uri}</a>)}</td></tr>)}</tbody></table></div></section>}
    </>
  );
}
