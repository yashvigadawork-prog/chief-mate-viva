'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Mic, Headphones } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const LENGTHS = [{ v: 25, q: 'About 6 to 10 main questions', t: 'Short sitting' }, { v: 45, q: 'About 12 to 18 main questions', t: 'Full sitting' }];
const MODES = [
  { v: 'minimal', t: 'Minimal', d: 'Only a calm indicator of whose turn it is. No transcript, no timer.' },
  { v: 'full', t: 'Full detail', d: 'Indicator, live waveform, live transcript, timer and the topic being tested.' },
] as const;

export function SetupForm({ repeatable, done, bank }: { repeatable: number; done: number; bank: number }) {
  const router = useRouter();
  const [duration, setDuration] = useState(25);
  const [ratio, setRatio] = useState(70);
  const [mode, setMode] = useState<'minimal' | 'full'>('full');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => { const m = localStorage.getItem('viva-display'); if (m === 'minimal' || m === 'full') setMode(m); }, []);
  const pick = (m: 'minimal' | 'full') => { setMode(m); localStorage.setItem('viva-display', m); }; // remembered

  async function start() {
    setBusy(true); setErr('');
    const r = await fetch('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ duration, newRatio: ratio, displayMode: mode }) });
    const j = await r.json();
    if (!r.ok) { setErr(j.error ?? 'Could not start the session'); setBusy(false); return; }
    router.push(`/exam/${j.id}`);
  }

  const Card = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={cn('min-h-20 rounded-xl border bg-white p-4 text-left shadow-sm transition-all hover:border-deep/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep', on ? 'border-deep ring-2 ring-deep/25' : 'border-border')}>{children}</button>
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-8">
        <section aria-labelledby="len"><h2 id="len" className="mb-3 text-lg font-semibold">Length</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {LENGTHS.map(l => <Card key={l.v} on={duration === l.v} onClick={() => setDuration(l.v)}>
              <div className="font-serif text-2xl text-navy">{l.v} minutes</div><div className="text-sm text-muted-foreground">{l.t} · about {l.q}</div></Card>)}
          </div>
        </section>
        <section aria-labelledby="mix"><h2 id="mix" className="mb-3 text-lg font-semibold">New and repeat questions</h2>
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex items-baseline justify-between"><span className="tnum font-serif text-2xl text-navy">{ratio}% new</span><span className="tnum text-muted-foreground">{100 - ratio}% repeat</span></div>
            <Slider className="mt-4" value={[ratio]} min={0} max={100} step={5} onValueChange={v => setRatio(Array.isArray(v) ? v[0] : (v as number))} aria-label="Percentage of new questions" />
            <p className="mt-3 text-sm text-muted-foreground">
              {repeatable ? `Repeat questions come only from your ${repeatable} Weak or Improving topics, weakest first.` : 'Nothing to repeat yet. Until you have scored sessions, every question will be new.'}
            </p>
          </div>
        </section>
        <section aria-labelledby="disp"><h2 id="disp" className="mb-3 text-lg font-semibold">Exam room display</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {MODES.map(m => <Card key={m.v} on={mode === m.v} onClick={() => pick(m.v)}><div className="font-semibold text-navy">{m.t}</div><div className="mt-1 text-sm text-muted-foreground">{m.d}</div></Card>)}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Your choice is remembered on this device.</p>
        </section>
        <section aria-labelledby="vc"><h2 id="vc" className="mb-2 text-lg font-semibold">Examiner voice</h2>
          <Link href="/voices" className="text-sm text-deep underline underline-offset-4">Listen to the voices and choose one</Link></section>
      </div>
      <aside className="space-y-4 lg:sticky lg:top-10 lg:self-start">
        <div className="rounded-xl bg-navy p-5 text-sidebar-foreground">
          <h2 className="font-serif text-xl text-white">Before you enter</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li className="flex gap-2"><Headphones className="mt-0.5 size-4 shrink-0 text-sidebar-primary" />Use headphones in a quiet room.</li>
            <li className="flex gap-2"><Mic className="mt-0.5 size-4 shrink-0 text-sidebar-primary" />Allow the microphone when the browser asks.</li>
          </ul>
          <p className="mt-4 text-xs text-sidebar-foreground/70">The examiner is strict on purpose and starts at once. {done} session{done === 1 ? '' : 's'} completed · {bank.toLocaleString()} questions in the bank.</p>
        </div>
        {err && <p role="alert" className="rounded-lg border border-destructive/40 bg-white p-3 text-sm text-destructive">{err}</p>}
        <Button size="lg" className="h-14 w-full bg-navy text-base hover:bg-deep" onClick={start} disabled={busy}>
          {busy ? <><Loader2 className="mr-2 size-4 animate-spin" />Preparing questions…</> : 'Begin examination'}
        </Button>
      </aside>
    </div>
  );
}
