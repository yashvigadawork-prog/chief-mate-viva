'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Check, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { transcribe } from '@/lib/hl-whisper';
import { cn } from '@/lib/utils';
import { reviewTally } from '@/lib/review-ui';

// Scoring after the viva, one question at a time (phone first). The data, the save calls and the rules are the same as before; only the layout is new.
const J = { 'content-type': 'application/json' };
const KIND: Record<string, string> = { question: 'Question asked', answer: 'Candidate answer', followup_q: 'Follow-up asked', followup_a: 'Follow-up answer' };
const t = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const big = 'min-h-12 text-base';
const Scale = ({ v, on, name }: { v?: number; on: (n: number) => void; name: string }) => <div className="flex gap-2" role="radiogroup" aria-label={name}>{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={v === n} onClick={() => on(n)} className={cn('h-14 flex-1 rounded-xl border-2 text-xl font-semibold transition-colors', v === n ? 'border-deep bg-navy text-white' : 'bg-white hover:bg-accent')}>{n}</button>)}</div>;

function Segment({ id, s, locked, reload }: { id: string; s: any; locked: boolean; reload: () => void }) {
  const [text, setText] = useState(s.transcript ?? ''); const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  useEffect(() => setText(s.transcript ?? ''), [s.transcript]);
  const patch = async (b: any) => { const r = await fetch(`/api/hl/${id}/segment`, { method: 'PATCH', headers: J, body: JSON.stringify({ segmentId: s.id, ...b }) }); if (!r.ok) setErr((await r.json()).error); reload(); };
  async function run() {
    setBusy('Loading audio…'); setErr('');
    try { const a = await fetch(`/api/hl/${id}/audio?segment=${s.id}`); if (!a.ok) throw new Error('No audio for this segment'); const r = await transcribe(await a.blob(), setBusy);
      // The model sometimes writes a stock phrase for silence; treat a short silent clip like that as "no speech".
      const stock = /^(you|thank you|thanks|bye|thanks for watching)\.?$/i.test(r.text.trim()) && r.audioSeconds < 6;
      setBusy(''); await patch({ transcript: stock ? '' : r.text, machine: true }); if (stock) setErr('No speech detected in this clip.'); }
    catch (e: any) { setErr(String(e?.message ?? e)); setBusy(''); }
  }
  return (
    <div className="rounded-xl border bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-base"><span className="font-semibold text-navy">{KIND[s.kind]} <span className="tnum text-sm font-normal text-muted-foreground">{t(s.start_ms)} to {s.end_ms != null ? t(s.end_ms) : '…'}</span></span>
        <label className="flex items-center gap-2 text-sm">Who spoke
          <select disabled={locked} value={s.speaker} onChange={e => patch({ speaker: e.target.value })} className="h-11 rounded-lg border px-2 text-base"><option value="examiner">Examiner</option><option value="candidate">Candidate</option></select></label></div>
      <p className="text-sm text-muted-foreground">{s.speaker_source === 'manual' ? 'Speaker set by you.' : 'Speaker worked out from your button taps.'}</p>
      {s.has_audio ? <audio controls preload="none" className="mt-2 h-10 w-full" src={`/api/hl/${id}/audio?segment=${s.id}`} /> : <p className="mt-2 text-sm text-muted-foreground">No audio saved for this part.</p>}
      <textarea disabled={locked} value={text} onChange={e => setText(e.target.value)} onBlur={() => text !== (s.transcript ?? '') && patch({ transcript: text })} rows={Math.max(3, Math.min(8, Math.ceil(text.length / 60)))} placeholder="No transcript yet. Tap “Write it out on this device”, or type it." className="mt-2 w-full rounded-lg border p-3 text-base" />
      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
        {s.transcript_status === 'machine' && <span className="rounded bg-[#fff6e0] px-2 py-1 text-[#7a5a14]">Written by the computer, not checked</span>}{s.transcript_status === 'edited' && <span className="rounded bg-accent px-2 py-1">Edited by you</span>}
        <Button variant="outline" className="min-h-11" disabled={locked || !!busy || !s.has_audio} onClick={run}>{busy ? <><Loader2 className="mr-1 size-4 animate-spin" aria-hidden />{busy}</> : 'Write it out on this device'}</Button>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5" disabled={locked || !text.trim()} checked={s.reviewed} onChange={e => patch({ reviewed: e.target.checked })} />I have checked this against the audio</label>
        {err && <span className="text-destructive">{err}</span>}</div>
    </div>
  );
}

function AiBox({ id, ord, label, onDone }: { id: string; ord: number | null; label: string; onDone: () => void }) {
  const [pv, setPv] = useState<any>(null); const [ok, setOk] = useState(false); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const call = async (b: any) => { const r = await fetch(`/api/hl/${id}/ai`, { method: 'POST', headers: J, body: JSON.stringify({ ord, ...b }) }); return { ok: r.ok, j: await r.json() }; };
  async function preview() { setErr(''); const r = await call({ action: 'preview' }); if (!r.ok) setErr(r.j.error); else setPv(r.j); }
  async function send() { setBusy(true); const r = await call({ action: 'send', consent: true, hash: pv.hash }); setBusy(false); if (!r.ok) setErr(r.j.error); else { setPv(null); onDone(); } }
  return (<div className="mt-3">
    {!pv && <Button variant="outline" className={big} onClick={preview}><Sparkles className="mr-2 size-4" aria-hidden />{label}</Button>}
    {err && <p role="alert" className="mt-1 text-sm text-destructive">{err}</p>}
    {pv && <div className="mt-2 rounded-xl border-2 border-brass/50 bg-[#fffaf0] p-3 text-base"><p className="font-semibold text-navy">This exact text will be sent to Google for AI processing:</p><p className="text-sm text-muted-foreground">{pv.note}</p>
      <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-white p-2 text-sm">{pv.text}</pre>
      <label className="mt-2 flex items-start gap-3"><input type="checkbox" className="mt-1 size-5" checked={ok} onChange={e => setOk(e.target.checked)} />I agree to send this text to Google. The suggestions will not become scores unless I confirm them.</label>
      <div className="mt-2 flex gap-2"><Button className={cn(big, 'bg-navy')} disabled={!ok || busy} onClick={send}>{busy ? 'Sending…' : 'Send and get suggestions'}</Button><Button variant="ghost" className={big} onClick={() => setPv(null)}>Cancel</Button></div></div>}</div>);
}

export function HumanReview({ id, role }: { id: string; role: 'owner' | 'guest' }) {
  const router = useRouter(); const [d, setD] = useState<any>(null); const [sc, setSc] = useState<Record<string, any>>({}); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(''); const [t2, setT2] = useState<Record<string, number>>({}); const [t2c, setT2c] = useState('');
  const [step, setStep] = useState<number | 'overall' | null>(null);
  const load = useCallback(async () => { const r = await fetch(`/api/hl/${id}/review`); if (r.ok) setD(await r.json()); }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!d) return; const s: any = {}; for (const q of d.qs) { s[q.ord] = s[q.ord] ?? { scores: {}, reasons: {}, comment: q.examiner_comment ?? '' }; for (const x of d.scores.filter((x: any) => x.session_question_id === q.id)) s[q.ord].scores[x.category_key] = x.score; } setSc(p => ({ ...s, ...Object.fromEntries(Object.entries(p).map(([k, v]: any) => [k, { ...s[k], ...v, scores: { ...s[k]?.scores, ...v.scores } }])) })); const t: any = {}; for (const x of d.t2) t[x.category_key] = x.score; setT2(p => ({ ...t, ...p })); }, [d?.scores, d?.qs, d?.t2]); // eslint-disable-line
  useEffect(() => { if (d?.h?.overall_comment) setT2c(c => c || d.h.overall_comment); }, [d?.h?.overall_comment]);
  useEffect(() => { if (d && step === null) { const first = d.qs.find((q: any) => !d.cats.filter((c: any) => c.tier === 1).every((c: any) => d.scores.some((x: any) => x.session_question_id === q.id && x.category_key === c.key))); setStep(first ? first.ord : d.qs.length ? d.qs[0].ord : 'overall'); } }, [d, step]);
  if (!d || step === null) return <p className="text-base text-muted-foreground">Loading…</p>;
  const t1 = d.cats.filter((c: any) => c.tier === 1), t2c_ = d.cats.filter((c: any) => c.tier === 2); const locked = d.h.session_status === 'completed';
  const savedQ = (q: any) => t1.every((c: any) => d.scores.some((x: any) => x.session_question_id === q.id && x.category_key === c.key));
  const saved2 = t2c_.every((c: any) => d.t2.some((x: any) => x.category_key === c.key));
  const tally = reviewTally(d.qs.map((q: any) => savedQ(q)), saved2);
  async function saveQ(q: any) { setBusy('q' + q.ord); setMsg(''); const r = await fetch(`/api/hl/${id}/scores`, { method: 'POST', headers: J, body: JSON.stringify({ kind: 'tier1', ord: q.ord, ...sc[q.ord] }) }); const j = await r.json(); setBusy(''); if (!r.ok) { setMsg(j.error); return false; } setMsg(`Question ${q.ord} saved.`); await load(); return true; }
  async function saveT2() { setBusy('t2'); setMsg(''); const r = await fetch(`/api/hl/${id}/scores`, { method: 'POST', headers: J, body: JSON.stringify({ kind: 'tier2', scores: t2, comment: t2c }) }); const j = await r.json(); setBusy(''); if (!r.ok) { setMsg(j.error); return false; } setMsg('Overall scores saved.'); await load(); return true; }
  async function complete() {
    const unscored = tally.questionsLeft; if (unscored && !window.confirm(`${unscored} question${unscored > 1 ? 's have' : ' has'} no scores and will not count. Finish anyway?`)) return;
    setBusy('done'); const r = await fetch(`/api/hl/${id}/complete`, { method: 'POST' }); const j = await r.json(); if (r.ok) router.push(`/human/${id}/report`); else { setMsg(j.error); setBusy(''); } }
  const aiOf = (q: any, k: string) => d.ai.find((a: any) => a.session_question_id === q.id && a.category_key === k && a.decision === 'pending');
  const idx = step === 'overall' ? d.qs.length : d.qs.findIndex((q: any) => q.ord === step); const q = step === 'overall' ? null : d.qs[idx];
  const go = (i: number) => { setMsg(''); setStep(i >= d.qs.length ? 'overall' : d.qs[i].ord); window.scrollTo({ top: 0 }); };
  const allChosen = q ? t1.every((c: any) => sc[q.ord]?.scores?.[c.key]) : t2c_.every((c: any) => t2[c.key]);
  const mean = q && allChosen ? t1.reduce((a: number, c: any) => a + sc[q.ord].scores[c.key], 0) / t1.length : null;
  const setScore = (qo: number, k: string, n: number) => !locked && setSc(p => ({ ...p, [qo]: { ...p[qo], scores: { ...p[qo]?.scores, [k]: n } } }));

  return (
    <div className="space-y-5 pb-44">
      <div><h1 className="text-3xl font-semibold text-navy">Score the viva</h1>
        <p className="mt-2 max-w-3xl text-base text-muted-foreground">Go through each question, give three scores from 1 to 5, and save. Question scores judge the technical content only, not nerves, accent or speed. Nothing counts until you save it. <b>{tally.done} of {tally.total} steps saved.</b></p></div>
      {locked && <p className="rounded-xl border bg-white p-3 text-base">This viva is finished and its scores are locked. <Link className="text-deep underline" href={`/human/${id}/report`}>Open the report</Link></p>}

      <nav aria-label="Steps" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {d.qs.map((x: any, i: number) => <button key={x.id} onClick={() => go(i)} aria-current={step === x.ord ? 'step' : undefined} className={cn('min-h-12 shrink-0 rounded-xl border-2 px-4 text-base font-medium', step === x.ord ? 'border-deep bg-accent/60 text-navy' : 'border-border bg-white')}>{savedQ(x) ? '✓ ' : ''}Question {x.ord}</button>)}
        <button onClick={() => go(d.qs.length)} aria-current={step === 'overall' ? 'step' : undefined} className={cn('min-h-12 shrink-0 rounded-xl border-2 px-4 text-base font-medium', step === 'overall' ? 'border-deep bg-accent/60 text-navy' : 'border-border bg-white')}>{saved2 ? '✓ ' : ''}Overall</button>
      </nav>
      {msg && <p role="status" className="rounded-xl border bg-white p-3 text-base">{msg}</p>}

      {q && (() => { const segs = d.segs.filter((s: any) => s.session_question_id === q.id); const ticked: string[] = q.checklist; const fus = d.fus.filter((f: any) => f.session_question_id === q.id); return (
        <section className="space-y-4">
          <div className="rounded-2xl border-2 bg-white p-5 shadow-sm"><p className="text-sm font-medium text-brass">Question {q.ord} of {d.qs.length} · {q.topic_code} {q.topic_title}</p>
            <h2 className="mt-1 text-2xl font-medium leading-snug text-navy">{q.question_text}</h2></div>

          <div className="rounded-2xl border bg-white p-4"><h3 className="text-lg font-semibold text-navy">Points the candidate made</h3>
            <p className="text-sm text-muted-foreground">✓ means you ticked it during the viva.</p>
            <ul className="mt-2 space-y-2 text-base">{q.pack_snapshot.essential_points.map((p: any) => <li key={p.id} className={cn('rounded-lg p-3', ticked.includes(p.id) ? 'bg-[#dcefe5]' : 'bg-muted/50')}><b>{ticked.includes(p.id) ? '✓ Made' : '✗ Not made'}:</b> {p.text}</li>)}</ul>
            <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center text-base font-medium text-deep underline">What a good answer says</summary><p className="rounded-lg bg-muted/40 p-3 text-base">{q.pack_snapshot.model_answer.map((x: any) => x.text).join(' ')}</p></details></div>

          <details className="rounded-2xl border bg-white"><summary className="flex min-h-14 cursor-pointer items-center px-4 text-base font-semibold text-navy">Listen back and check what was said</summary>
            <div className="space-y-3 border-t p-3">{segs.length ? segs.map((s: any) => <Segment key={s.id} id={id} s={s} locked={locked} reload={load} />) : <p className="text-base text-muted-foreground">No recorded parts for this question.</p>}
              {fus.length > 0 && <p className="text-sm text-muted-foreground">Follow-ups asked: {fus.map((f: any) => `${f.text} (${f.source})`).join(' · ')}</p>}</div></details>

          <div className="rounded-2xl border-2 border-deep/30 bg-white p-4"><h3 className="text-lg font-semibold text-navy">Your scores for this question</h3>
            <p className="text-sm text-muted-foreground">1 = weak, 5 = excellent.</p>
            <div className="mt-3 space-y-5">{t1.map((c: any) => { const a = aiOf(q, c.key); const mine = sc[q.ord]?.scores?.[c.key]; return (
              <div key={c.key}><p className="text-base font-semibold text-navy">{c.name}</p>{c.descriptor && <p className="text-sm text-muted-foreground">{c.descriptor}</p>}
                <div className="mt-2"><Scale name={c.name} v={mine} on={n => setScore(q.ord, c.key, n)} /></div>
                {a && <div className="mt-2 rounded-xl border border-brass/40 bg-[#fffaf0] p-3 text-sm"><p><b>AI suggestion (not final): {a.score}</b> · {a.reference_point}</p>{a.quote && <p className="italic">“{a.quote}”</p>}<p className="text-muted-foreground">{a.rationale}</p>
                  <Button variant="outline" className="mt-2 min-h-11" onClick={() => setScore(q.ord, c.key, a.score)}>Use {a.score}</Button>
                  {mine && mine !== a.score && <input placeholder="Why you differ (optional)" value={sc[q.ord]?.reasons?.[c.key] ?? ''} onChange={e => setSc(p => ({ ...p, [q.ord]: { ...p[q.ord], reasons: { ...p[q.ord]?.reasons, [c.key]: e.target.value } } }))} className="mt-2 h-11 w-full rounded-lg border px-3 text-base" />}</div>}</div>); })}</div>
            <label className="mt-4 block text-base font-semibold text-navy">Your comment on this answer (optional)
              <textarea value={sc[q.ord]?.comment ?? ''} onChange={e => setSc(p => ({ ...p, [q.ord]: { ...p[q.ord], comment: e.target.value } }))} rows={3} placeholder="Anything to remember" className="mt-1 w-full rounded-lg border p-3 text-base font-normal" /></label>
            <p className="mt-3 text-base">Technical average: <b>{mean == null ? '–' : mean.toFixed(2)}</b></p>
            {d.h.ai_enabled && !locked && <AiBox id={id} ord={q.ord} label="Ask AI to suggest scores" onDone={load} />}</div>
        </section>); })()}

      {step === 'overall' && <section className="space-y-4">
        <div className="rounded-2xl border-2 bg-white p-5 shadow-sm"><h2 className="text-2xl font-semibold text-navy">How the candidate came across</h2><p className="mt-1 text-base text-muted-foreground">Scored by you, once for the whole viva. 1 = weak, 5 = excellent.</p></div>
        <div className="rounded-2xl border-2 border-deep/30 bg-white p-4"><div className="space-y-5">{t2c_.map((c: any) => { const a = d.ai.find((x: any) => x.session_question_id == null && x.category_key === c.key && x.decision === 'pending'); return (
          <div key={c.key}><p className="text-base font-semibold text-navy">{c.name}</p>{c.descriptor && <p className="text-sm text-muted-foreground">{c.descriptor}</p>}<div className="mt-2"><Scale name={c.name} v={t2[c.key]} on={n => !locked && setT2(p => ({ ...p, [c.key]: n }))} /></div>
            {a && <p className="mt-1 text-sm text-[#7a5a14]">AI estimate, unconfirmed (not used anywhere until you enter a score): {a.score}{a.quote && ` · “${a.quote}”`}</p>}</div>); })}</div>
          <label className="mt-4 block text-base font-semibold text-navy">Overall comments (optional)<textarea value={t2c} onChange={e => setT2c(e.target.value)} rows={3} placeholder="Overall comments on the viva" className="mt-1 w-full rounded-lg border p-3 text-base font-normal" /></label>
          {d.h.ai_enabled && !locked && <AiBox id={id} ord={null} label="Ask AI for an estimate" onDone={load} />}</div>
        <div className="rounded-2xl border bg-white p-4"><h3 className="text-lg font-semibold text-navy">When you are done</h3>
          <p className="mt-1 text-base text-muted-foreground">Finishing locks the scores, updates your topic strengths and the dashboard, and builds the report. It happens once.</p>
          {tally.questionsLeft > 0 && <p className="mt-2 rounded-lg bg-[#f6ecd6] p-3 text-base text-st-improving">{tally.questionsLeft} question{tally.questionsLeft > 1 ? 's have' : ' has'} no scores yet. Unscored questions do not count.</p>}
          <Button size="lg" className="mt-3 h-14 w-full bg-navy text-base hover:bg-deep sm:w-auto sm:px-8" disabled={locked || busy === 'done' || tally.questionsScored === 0} onClick={complete}>{busy === 'done' ? <Loader2 className="mr-2 size-5 animate-spin" aria-hidden /> : <Check className="mr-2 size-5" aria-hidden />}Finish the viva and make the report</Button>
          {tally.questionsScored === 0 && <p className="mt-2 text-sm text-muted-foreground">Save the scores for at least one question first.</p>}</div>
      </section>}

      <details className="rounded-2xl border bg-white"><summary className="flex min-h-14 cursor-pointer items-center px-4 text-base font-semibold text-navy">More options</summary>
        <div className="space-y-4 border-t p-4">
          <div><h3 className="text-base font-semibold text-navy">The whole recording</h3>
            {d.fullParts.length ? d.fullParts.map((p: number) => <div key={p} className="mt-2"><p className="text-sm text-muted-foreground">Part {p + 1}</p><audio controls preload="none" className="w-full" src={`/api/hl/${id}/audio?segment=full&part=${p}`} /></div>) : <p className="mt-1 text-base text-muted-foreground">No full recording saved (it may have passed its retention period).</p>}
            <p className="mt-1 text-sm text-muted-foreground">Browsers cannot always jump within a recording made live, so use the clips under &ldquo;Listen back&rdquo; to go straight to an answer.</p></div>
          {role === 'owner' && <label className="flex items-start gap-3 text-base"><input type="checkbox" className="mt-1 size-5" disabled={locked} checked={d.h.ai_enabled} onChange={async e => { await fetch(`/api/hl/${id}/ai`, { method: 'POST', headers: J, body: JSON.stringify({ action: 'enable', on: e.target.checked }) }); load(); }} /><span><b>Allow AI to suggest scores (off by default).</b> If on, you will be shown the exact anonymised transcript text before anything is sent to Google. Audio is never sent.</span></label>}
        </div></details>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-white/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(11,37,69,0.08)] backdrop-blur"><div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base font-medium text-navy">{step === 'overall' ? (saved2 ? 'Overall scores are saved.' : allChosen ? 'Ready to save the overall scores.' : 'Give all five overall scores to save.') : savedQ(q) ? `Question ${q.ord} is saved.` : allChosen ? 'Ready to save this question.' : 'Give all three scores to save.'}</p>
        <div className="flex gap-2">
          {idx > 0 && <Button variant="outline" className="h-14 px-5 text-base" onClick={() => go(idx - 1)}><ArrowLeft className="mr-1 size-4" aria-hidden />Back</Button>}
          {q ? <>
              {!locked && <Button size="lg" className="h-14 flex-1 bg-navy text-base hover:bg-deep sm:flex-none sm:px-8" disabled={!allChosen || busy === 'q' + q.ord} onClick={async () => { if (await saveQ(q)) go(idx + 1); }}>{busy === 'q' + q.ord ? <Loader2 className="mr-2 size-5 animate-spin" aria-hidden /> : null}{idx + 1 >= d.qs.length ? 'Save and go to overall' : 'Save and next question'}</Button>}
              {(locked || savedQ(q)) && <Button variant="outline" className="h-14 px-5 text-base" onClick={() => go(idx + 1)}>Next</Button>}</>
            : !locked && <Button size="lg" className="h-14 flex-1 bg-navy text-base hover:bg-deep sm:flex-none sm:px-8" disabled={!allChosen || busy === 't2'} onClick={saveT2}>{busy === 't2' ? <Loader2 className="mr-2 size-5 animate-spin" aria-hidden /> : null}Save overall scores</Button>}
        </div></div></div>
    </div>
  );
}
