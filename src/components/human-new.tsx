'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Monitor, MonitorSmartphone, Globe } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const ARR = [
  { v: 'one', t: 'One device', d: 'You and the examiner share one screen. A Cover button hides the examiner notes before you take it back.', i: Monitor },
  { v: 'two', t: 'Two devices, same room', d: 'Examiner has the controls and notes; you see only a safe screen. The examiner device records.', i: MonitorSmartphone },
  { v: 'remote', t: 'Remote', d: 'Examiner and you in different places, with a built-in audio call that is recorded.', i: Globe },
] as const;

export function HumanNew() {
  const r = useRouter();
  const [arr, setArr] = useState<'one' | 'two' | 'remote'>('one');
  const [dur, setDur] = useState(25); const [ratio, setRatio] = useState(70);
  const [cand, setCand] = useState(''); const [exam, setExam] = useState(''); const [ret, setRet] = useState(90);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function go() {
    setBusy(true); setErr('');
    const res = await fetch('/api/hl/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ arrangement: arr, duration: dur, newRatio: ratio, candidateName: cand, examinerName: exam, retentionDays: ret }) });
    const j = await res.json(); if (!res.ok) { setErr(j.error ?? 'Could not start'); setBusy(false); return; } r.push(`/human/${j.id}/prepare`);
  }
  const Tile = ({ on, onClick, children }: any) => <button type="button" onClick={onClick} aria-pressed={on} className={cn('min-h-20 rounded-xl border bg-white p-4 text-left shadow-sm transition-all hover:border-deep/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-deep', on ? 'border-deep ring-2 ring-deep/25' : 'border-border')}>{children}</button>;
  return (
    <div className="space-y-8">
      <section><h2 className="mb-3 text-lg font-semibold">How will you sit?</h2>
        <div className="grid gap-3 md:grid-cols-3">{ARR.map(a => <Tile key={a.v} on={arr === a.v} onClick={() => setArr(a.v)}><a.i className="mb-2 size-6 text-deep" /><div className="font-semibold text-navy">{a.t}</div><div className="mt-1 text-sm text-muted-foreground">{a.d}</div></Tile>)}</div></section>
      <section className="grid gap-3 sm:grid-cols-2">
        {[25, 45].map(d => <Tile key={d} on={dur === d} onClick={() => setDur(d)}><div className="font-serif text-2xl text-navy">{d} minutes</div><div className="text-sm text-muted-foreground">about {d === 25 ? 6 : 12} main questions</div></Tile>)}
      </section>
      <section className="rounded-xl border bg-white p-5"><div className="flex justify-between"><span className="tnum font-serif text-2xl text-navy">{ratio}% new</span><span className="tnum text-muted-foreground">{100 - ratio}% repeat</span></div>
        <Slider className="mt-4" value={[ratio]} min={0} max={100} step={5} onValueChange={v => setRatio(Array.isArray(v) ? v[0] : (v as number))} aria-label="Percentage new" />
        <p className="mt-2 text-sm text-muted-foreground">Recommendations come from your weak, improving and untested topics. The examiner can change any of them.</p></section>
      <section className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-medium">Candidate name<input value={cand} onChange={e => setCand(e.target.value)} placeholder="You" className="mt-1 h-11 w-full rounded-lg border bg-white px-3" /></label>
        <label className="text-sm font-medium">Examiner name<input value={exam} onChange={e => setExam(e.target.value)} placeholder="Examiner" className="mt-1 h-11 w-full rounded-lg border bg-white px-3" /></label>
        <label className="text-sm font-medium">Keep audio for (days)<input type="number" min={1} max={3650} value={ret} onChange={e => setRet(+e.target.value)} className="mt-1 h-11 w-full rounded-lg border bg-white px-3" /><span className="text-xs font-normal text-muted-foreground">Transcripts and scores are kept for good.</span></label>
      </section>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <Button size="lg" className="h-14 bg-navy px-8 text-base hover:bg-deep" onClick={go} disabled={busy}>{busy ? <><Loader2 className="mr-2 size-4 animate-spin" />Choosing questions…</> : 'Prepare the viva'}</Button>
    </div>
  );
}
