'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Globe, Loader2, Monitor, MonitorSmartphone } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { SETUP_STEPS, StepBar } from '@/components/viva-steps';
import { cn } from '@/lib/utils';

const ARR = [
  { v: 'one', t: 'One device', d: 'The examiner and the candidate share one screen. A Cover button hides the examiner notes before the screen is passed back.', i: Monitor },
  { v: 'two', t: 'Two devices, same room', d: 'The examiner has the controls and notes. The candidate sees only a safe screen. The examiner device records.', i: MonitorSmartphone },
  { v: 'remote', t: 'Remote', d: 'The examiner and the candidate are in different places, with a built-in audio call that is recorded.', i: Globe },
] as const;
const MIX = [{ v: 70, t: 'Mostly new questions', d: '70% new, 30% repeats' }, { v: 50, t: 'Half and half', d: '50% new, 50% repeats' }, { v: 30, t: 'Mostly repeats', d: '30% new, 70% repeats' }];
const KEEP = [[7, '1 week'], [30, '1 month'], [90, '3 months'], [180, '6 months'], [365, '1 year']] as const;

// Step 1: how will you sit. Step 2: the details. Then the viva is created and Step 3 (getting the questions ready) opens by itself.
export function HumanNew() {
  const r = useRouter();
  const [step, setStep] = useState<1 | 2>(1); const [arr, setArr] = useState<'one' | 'two' | 'remote' | null>(null);
  const [dur, setDur] = useState(25); const [ratio, setRatio] = useState(70);
  const [cand, setCand] = useState(''); const [exam, setExam] = useState(''); const [ret, setRet] = useState(90);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function go() {
    setBusy(true); setErr('');
    const res = await fetch('/api/hl/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ arrangement: arr, duration: dur, newRatio: ratio, candidateName: cand, examinerName: exam, retentionDays: ret }) });
    const j = await res.json(); if (!res.ok) { setErr(j.error ?? 'Could not build the viva. Please try again.'); setBusy(false); return; } r.push(`/human/${j.id}/prepare?go=1`);
  }
  const Tile = ({ on, onClick, children }: any) => (
    <button type="button" onClick={onClick} aria-pressed={on} className={cn('relative min-h-16 w-full rounded-xl border-2 bg-white p-4 text-left shadow-sm transition-colors hover:border-deep/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep', on ? 'border-deep bg-accent/50' : 'border-border')}>
      {on && <Check className="absolute right-3 top-3 size-5 text-deep" aria-hidden />}{children}</button>);
  const field = 'mt-1 h-12 w-full rounded-lg border bg-white px-3 text-base';

  if (step === 1) return (
    <div className="space-y-5">
      <StepBar step={1} labels={SETUP_STEPS} />
      <div><h2 className="text-2xl font-semibold text-navy">How will you sit?</h2><p className="mt-1 text-base text-muted-foreground">Pick the one that matches today. You cannot change it after the viva starts.</p></div>
      <div className="grid gap-3 md:grid-cols-3">{ARR.map(a => <Tile key={a.v} on={arr === a.v} onClick={() => setArr(a.v)}><a.i className="mb-2 size-7 text-deep" aria-hidden /><div className="text-lg font-semibold text-navy">{a.t}</div><div className="mt-1 text-sm text-muted-foreground">{a.d}</div></Tile>)}</div>
      <Button size="lg" className="h-14 w-full bg-navy text-base hover:bg-deep sm:w-auto sm:px-10" disabled={!arr} onClick={() => setStep(2)}>Next</Button>
      {!arr && <p className="text-sm text-muted-foreground">Tap one of the three choices above to continue.</p>}
    </div>);

  return (
    <div className="space-y-6">
      <StepBar step={2} labels={SETUP_STEPS} />
      <div><h2 className="text-2xl font-semibold text-navy">Details</h2><p className="mt-1 text-base text-muted-foreground">Everything is already set to the usual choice. Change what you need, then build the viva.</p></div>

      <section aria-labelledby="len"><h3 id="len" className="text-base font-semibold text-navy">How long?</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">{[25, 45].map(d => <Tile key={d} on={dur === d} onClick={() => setDur(d)}><div className="font-serif text-2xl text-navy">{d} minutes</div><div className="text-sm text-muted-foreground">about {d === 25 ? 6 : 12} main questions</div></Tile>)}</div></section>

      <section aria-labelledby="mix"><h3 id="mix" className="text-base font-semibold text-navy">New questions or repeats?</h3>
        <p className="mt-1 text-sm text-muted-foreground">Questions are picked from the topics you are weakest in. Repeats bring back questions you were asked before.</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">{MIX.map(m => <Tile key={m.v} on={ratio === m.v} onClick={() => setRatio(m.v)}><div className="font-semibold text-navy">{m.t}</div><div className="text-sm text-muted-foreground">{m.d}</div></Tile>)}</div>
        <details className="mt-2 text-sm"><summary className="flex min-h-11 cursor-pointer items-center text-deep underline">Set an exact percentage</summary>
          <div className="rounded-xl border bg-white p-4"><div className="flex justify-between"><span className="tnum font-serif text-xl text-navy">{ratio}% new</span><span className="tnum text-muted-foreground">{100 - ratio}% repeat</span></div>
            <Slider className="mt-4" value={[ratio]} min={0} max={100} step={5} onValueChange={v => setRatio(Array.isArray(v) ? v[0] : (v as number))} aria-label="Percentage of new questions" /></div></details></section>

      <section className="grid gap-4 sm:grid-cols-2" aria-label="Names">
        <label className="text-base font-semibold text-navy">Candidate name<input value={cand} onChange={e => setCand(e.target.value)} placeholder="Candidate" autoComplete="off" className={cn(field, 'font-normal')} /></label>
        <label className="text-base font-semibold text-navy">Examiner name<input value={exam} onChange={e => setExam(e.target.value)} placeholder="Examiner" autoComplete="off" className={cn(field, 'font-normal')} /></label>
      </section>

      <section aria-labelledby="keep"><h3 id="keep" className="text-base font-semibold text-navy">Keep the audio recording for</h3>
        <div className="mt-2 flex flex-wrap gap-2">{KEEP.map(([d, t]) => <button key={d} type="button" aria-pressed={ret === d} onClick={() => setRet(d)} className={cn('min-h-12 rounded-full border-2 px-5 text-base', ret === d ? 'border-deep bg-accent/50 font-semibold text-navy' : 'border-border bg-white')}>{t}</button>)}</div>
        <p className="mt-1 text-sm text-muted-foreground">After this time the recording is deleted automatically. Scores and transcripts are kept.</p></section>

      {err && <p role="alert" className="rounded-lg border border-destructive/40 bg-white p-3 text-base text-destructive">{err}</p>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
        <Button variant="outline" className="h-14 text-base sm:px-8" onClick={() => setStep(1)} disabled={busy}><ArrowLeft className="mr-2 size-4" aria-hidden />Back</Button>
        <Button size="lg" className="h-14 bg-navy text-base hover:bg-deep sm:px-10" onClick={go} disabled={busy}>{busy ? <><Loader2 className="mr-2 size-5 animate-spin" aria-hidden />Building your viva…</> : 'Build my viva'}</Button>
      </div>
    </div>);
}
