import { redirect } from 'next/navigation';
import Link from 'next/link';
import { q } from '@/lib/db';
import { roleFor } from '@/lib/hl';
import { PageTitle, Wave } from '@/components/maritime';
import { CountUp, Reveal, ScoreBar, StatusBadge } from '@/components/bits';
import { AudioDeleteButton } from '@/components/audio-delete';

export const dynamic = 'force-dynamic';
const KIND: Record<string, string> = { question: 'Question asked', answer: 'Candidate answer', followup_q: 'Follow-up asked', followup_a: 'Follow-up answer' };
const when = (d: string) => new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export default async function HumanReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const role = await roleFor(id); if (!role) redirect('/login');
  const [h] = await q<any>(`SELECT h.*, s.status, s.started_at, s.ended_at, s.completed_seq, s.summary, s.overall_comment, s.duration_min FROM hl_sessions h JOIN sessions s ON s.id=h.session_id WHERE h.session_id=$1`, [id]);
  if (!h) redirect('/human'); if (h.phase !== 'done') redirect(`/human/${id}`);
  const cats = await q<any>(`SELECT key,tier,name FROM rubric_categories WHERE active ORDER BY tier,sort`); const t1 = cats.filter(c => c.tier === 1), t2 = cats.filter(c => c.tier === 2);
  const qs = await q<any>(`SELECT sq.*, t.title AS topic_title FROM session_questions sq JOIN topics t ON t.code=sq.topic_code WHERE sq.session_id=$1 AND sq.status='asked' ORDER BY sq.ord`, [id]);
  const segs = await q<any>(`SELECT s.*, EXISTS (SELECT 1 FROM hl_audio a WHERE a.segment_id=s.id) AS has_audio FROM hl_segments s WHERE s.session_id=$1 ORDER BY start_ms, id`, [id]);
  const fus = await q<any>(`SELECT f.* FROM hl_followups f JOIN session_questions sq ON sq.id=f.session_question_id WHERE sq.session_id=$1 ORDER BY f.ord`, [id]);
  const scores = await q<any>(`SELECT qs.* FROM question_scores qs JOIN session_questions sq ON sq.id=qs.session_question_id WHERE sq.session_id=$1`, [id]);
  const t2s = await q<any>(`SELECT * FROM session_scores WHERE session_id=$1`, [id]);
  const ai = await q<any>(`SELECT * FROM hl_ai WHERE session_id=$1 ORDER BY id`, [id]);
  const parts = await q<any>(`SELECT DISTINCT part FROM hl_audio WHERE session_id=$1 AND segment_id IS NULL ORDER BY part`, [id]);
  const titles = Object.fromEntries((await q<any>(`SELECT code,title FROM topics`)).map(t => [t.code, t.title])); const sum = h.summary ?? {};
  const dur = h.ended_at ? Math.round((new Date(h.ended_at).getTime() - new Date(h.started_at).getTime()) / 60000) : null;
  return (
    <div className="space-y-8">
      <PageTitle eyebrow={`Session ${h.completed_seq} · ${when(h.started_at)}`} title="Session report">
        <p className="text-sm text-muted-foreground">Human-led viva · {dur ?? '?'} min · Candidate: <b>{h.candidate_name}</b> · Examiner: <b>{h.examiner_name}</b> · {h.arrangement === 'one' ? 'one device' : h.arrangement === 'two' ? 'two devices' : 'remote'}</p>
      </PageTitle>
      {role === 'owner' && <p className="-mt-3 text-sm"><Link className="inline-flex min-h-11 items-center text-deep underline" href="/dashboard?mode=human">See your progress</Link></p>}

      <Reveal className="grid gap-4 md:grid-cols-2">
        {([['Reinforced this session', sum.reinforced], ['Still needing work', sum.needsWork], ['Newly Strong', sum.newlyStrong], ['Not scored (no confirmed scores)', sum.notAssessed], ['Decayed from Strong (not asked for 10 sessions)', sum.decayed]] as [string, string[]][]).filter(([, v]) => v?.length).map(([l, v]) => <div key={l} className="rounded-xl border bg-white p-4"><h3 className="text-sm font-semibold text-navy">{l}</h3><ul className="mt-2 space-y-1 text-sm text-muted-foreground">{v.map((c, i) => <li key={i}>{c} {titles[c] ?? ''}</li>)}</ul></div>)}
        {sum.gaps?.length > 0 && <div className="rounded-xl border bg-white p-4 md:col-span-2"><h3 className="text-sm font-semibold text-navy">Technical gaps exposed (essential points you did not tick)</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{sum.gaps.map((g: any, i: number) => <li key={i}><b className="text-foreground">{g.code}</b> {g.text}</li>)}</ul></div>}
      </Reveal>

      <section><h2 className="text-2xl font-semibold text-navy">How you came across</h2><Wave className="my-2" />
        <p className="mb-4 text-sm text-muted-foreground">Scored once for the whole viva, by the examiner.</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{t2.map((c, i) => { const v = t2s.find(x => x.category_key === c.key); const a = ai.find(x => x.session_question_id == null && x.category_key === c.key); return (
          <Reveal key={c.key} delay={i * 0.05} className="rounded-xl border bg-white p-4"><div className="flex items-baseline justify-between"><h3 className="text-sm font-semibold text-navy">{c.name}</h3><span className="font-serif text-3xl text-deep"><CountUp value={v?.score ?? null} decimals={0} /><span className="text-base text-muted-foreground">/5</span></span></div><div className="mt-2"><ScoreBar score={v?.score ?? null} /></div>
            <p className="mt-2 text-xs text-muted-foreground">Scored by the examiner{v?.explanation && v.explanation !== 'Scored by the examiner' ? `: ${v.explanation}` : ''}</p>{a && <p className="mt-1 text-xs text-[#7a5a14]">AI estimate {a.score} ({a.decision === 'accepted' ? 'confirmed by examiner' : a.decision === 'overridden' ? `overridden → ${a.final_score}${a.override_reason ? `: ${a.override_reason}` : ''}` : 'never confirmed'})</p>}</Reveal>); })}</div>
        {h.overall_comment && <p className="mt-3 rounded-xl border bg-white p-4 text-sm"><b>Examiner's overall comments:</b> {h.overall_comment}</p>}</section>

      <section><h2 className="text-2xl font-semibold text-navy">Question by question</h2><Wave className="my-2" />
        <div className="space-y-6">{qs.map(q => { const mine = scores.filter(x => x.session_question_id === q.id); const sg = segs.filter(s => s.session_question_id === q.id); const fu = fus.filter(f => f.session_question_id === q.id); const P = q.pack_snapshot; return (
          <Reveal key={q.id} className="rounded-xl border bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-wider text-brass">Question {q.ord} · {q.topic_code}</p><h3 className="mt-1 text-lg font-semibold text-navy">{q.topic_title}</h3><p className="mt-1 text-base text-navy">{q.question_text}</p><p className="mt-1 text-xs text-muted-foreground">Wording version {q.question_version}</p></div>
              <div className="text-right"><div className="font-serif text-3xl text-deep"><CountUp value={q.tech_mean == null ? null : +q.tech_mean} decimals={2} /><span className="text-base text-muted-foreground">/5</span></div><p className="text-xs text-muted-foreground">technical average</p></div></div>
            {q.mastery_change && <p className="mt-3 flex flex-wrap items-center gap-2 text-sm"><b>{q.topic_code} {q.topic_title}:</b><StatusBadge status={q.mastery_change.to} from={q.mastery_change.from} /><span className="text-muted-foreground">({q.mastery_change.from} → {q.mastery_change.to})</span></p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-3">{t1.map(c => { const sc = mine.find(x => x.category_key === c.key); const a = ai.find(x => x.session_question_id === q.id && x.category_key === c.key); return (
              <div key={c.key} className="rounded-lg bg-muted/50 p-3"><div className="flex items-baseline justify-between"><span className="text-xs font-medium text-navy">{c.name}</span><span className="font-serif text-xl text-deep">{sc?.score ?? '–'}</span></div><div className="mt-1"><ScoreBar score={sc?.score ?? null} /></div>
                <p className="mt-2 text-xs text-muted-foreground">Scored by the examiner</p>{a && <p className="mt-1 text-[11px] text-[#7a5a14]">AI suggested {a.score} ({a.reference_point}) → {a.decision === 'accepted' ? 'examiner agreed' : a.decision === 'overridden' ? `examiner chose ${a.final_score}${a.override_reason ? `: ${a.override_reason}` : ''}` : 'not confirmed'}{a.quote ? ` · “${a.quote}”` : ''}</p>}</div>); })}</div>
            {q.examiner_comment && <p className="mt-3 text-sm"><b>Examiner's comments:</b> {q.examiner_comment}</p>}
            <details className="mt-4 rounded-lg border" open>
              <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium text-navy">Full question and answer sequence</summary>
              <div className="space-y-2 border-t p-3 text-sm">{sg.map((s: any) => <div key={s.id} className={`rounded-lg p-2.5 ${s.speaker === 'candidate' ? 'bg-accent/60' : ''}`}><p><span className="mr-2 text-[11px] font-semibold uppercase tracking-wider text-brass">{KIND[s.kind]} · {s.speaker === 'candidate' ? 'Candidate' : 'Examiner'} · {mmss(s.start_ms)}–{s.end_ms != null ? mmss(s.end_ms) : '…'}</span></p>
                {s.has_audio && <audio controls preload="none" className="mt-1 h-9 w-full" src={`/api/hl/${id}/audio?segment=${s.id}`} />}<p className="mt-1 whitespace-pre-wrap">{s.transcript || <span className="text-muted-foreground">No transcript.</span>}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{s.transcript_status === 'machine' ? 'Written by the computer' : s.transcript_status === 'edited' ? 'Edited by the examiner' : 'No transcript'}{s.reviewed ? ' · checked against the audio' : ''}{s.speaker_source === 'manual' ? ' · speaker corrected by hand' : ''}</p></div>)}
                {!sg.length && <p className="text-muted-foreground">No recording was kept for this question.</p>}</div>
            </details>
            {fu.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Follow-ups asked: {fu.map(f => `${f.text} (${f.source})`).join(' · ')}</p>}
            <details className="mt-3 rounded border p-2 text-sm"><summary className="cursor-pointer font-medium text-navy">Answer guide used (frozen when the viva began)</summary>
              <p className="mt-2"><b>Model answer:</b> {P.model_answer.map((x: any) => x.text).join(' ')}</p><ul className="ml-4 mt-1 list-disc">{P.essential_points.map((p: any) => <li key={p.id}>{q.checklist.includes(p.id) ? '✓ shown' : '✗ not shown'}: {p.text}</li>)}</ul>
              {P.regulations?.length > 0 && <p className="mt-1"><b>References:</b> {P.regulations.map((x: any) => x.text).join(' · ')}</p>}</details>
          </Reveal>); })}</div></section>

      <section className="rounded-xl border bg-white p-5"><h2 className="font-serif text-xl text-navy">Full recording</h2>
        {parts.length ? parts.map((p: any) => <audio key={p.part} controls preload="none" className="mt-2 w-full" src={`/api/hl/${id}/audio?segment=full&part=${p.part}`} />) : <p className="mt-1 text-sm text-muted-foreground">{h.audio_deleted_at ? 'The audio was deleted. Transcripts, scores and mastery history remain.' : 'No full recording saved.'}</p>}
        <p className="mt-2 text-xs text-muted-foreground">Audio is kept for {h.retention_days} days from the viva, then deleted automatically. Transcripts, scores and mastery history are kept.</p>{role === 'owner' && !h.audio_deleted_at && <AudioDeleteButton id={id} />}</section>
    </div>
  );
}
