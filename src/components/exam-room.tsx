'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Square } from 'lucide-react';
import { LiveExam, type Line, type Speaker } from '@/lib/live-client';

const mmss = (ms: number) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

// Two states, cross-faded. Gentle pulse on the active one. Words only for screen readers.
function Indicator({ speaker }: { speaker: Speaker }) {
  return (
    <div className="relative grid size-40 place-items-center" role="status" aria-live="polite">
      <span className="sr-only">{speaker === 'examiner' ? 'The examiner is speaking' : 'Your turn to speak'}</span>
      <AnimatePresence mode="sync" initial={false}>
        <motion.div key={speaker} className="absolute inset-0 grid place-items-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: 'linear' }}>
          {speaker === 'examiner'
            ? <div className="size-24 animate-[breathe_3.2s_ease-in-out_infinite] rounded-full bg-[#9aa0a9]/80" />
            : <div className="size-24 animate-[breathe_3.2s_ease-in-out_infinite] rounded-full border-2 border-[#6d727b]" />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// One continuous smooth line. Reads the examiner's voice while they speak, otherwise your microphone.
function Waveform({ analysers, speaker }: { analysers: React.RefObject<{ mic?: AnalyserNode; out?: AnalyserNode }>; speaker: Speaker }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sp = useRef(speaker); sp.current = speaker;
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!; let raf = 0; const N = 96; const y = new Float32Array(N);
    const fit = () => { const d = devicePixelRatio || 1; c.width = c.clientWidth * d; c.height = c.clientHeight * d; };
    fit(); addEventListener('resize', fit);
    const data = new Uint8Array(1024);
    const draw = () => {
      const an = sp.current === 'examiner' ? analysers.current?.out : analysers.current?.mic;
      an?.getByteTimeDomainData(data);
      for (let i = 0; i < N; i++) {
        let v = 0; if (an) { const a = Math.floor((i / N) * 1024), b = Math.floor(((i + 1) / N) * 1024); let s = 0; for (let k = a; k < b; k++) s += data[k] - 128; v = s / (b - a) / 128; }
        y[i] += (v - y[i]) * 0.25; // smoothing: no jitter
      }
      const w = c.width, h = c.height; g.clearRect(0, 0, w, h);
      g.strokeStyle = '#8b9099'; g.lineWidth = 1.5 * (devicePixelRatio || 1); g.beginPath();
      for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * w, yy = h / 2 + y[i] * h * 0.9; if (!i) g.moveTo(x, yy); else { const px = ((i - 1) / (N - 1)) * w, py = h / 2 + y[i - 1] * h * 0.9; g.quadraticCurveTo(px, py, (x + px) / 2, (yy + py) / 2); } }
      g.stroke(); raf = requestAnimationFrame(draw);
    };
    draw(); return () => { cancelAnimationFrame(raf); removeEventListener('resize', fit); };
  }, [analysers]);
  return <canvas ref={ref} className="h-24 w-full" aria-hidden />;
}

export function ExamRoom({ id, mode, durationMin, savedLines = 0 }: { id: string; mode: 'minimal' | 'full'; durationMin: number; savedLines?: number }) {
  const router = useRouter();
  const [phase, setPhase] = useState<'ready' | 'live' | 'ending'>('ready');
  const [speaker, setSpeaker] = useState<Speaker>('examiner');
  const [lines, setLines] = useState<Line[]>([]);
  const [topic, setTopic] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  const exam = useRef<LiveExam | null>(null);
  const an = useRef<{ mic?: AnalyserNode; out?: AnalyserNode }>({});
  const scroller = useRef<HTMLDivElement>(null);
  const t0 = useRef(0); const starting = useRef(false); // a second tap while the first start is still connecting would create a second examiner

  useEffect(() => { if (phase !== 'live') return; const t = setInterval(() => setElapsed(Date.now() - t0.current), 1000); return () => clearInterval(t); }, [phase]);
  useEffect(() => { scroller.current?.scrollTo({ top: 1e9 }); }, [lines]);
  useEffect(() => () => { exam.current?.finish('stopped'); }, []);

  const begin = useCallback(async () => {
    if (starting.current) return; starting.current = true; setBusy(true);
    setError(''); t0.current = Date.now();
    const e = new LiveExam(id, durationMin, {
      onSpeaker: setSpeaker, onLines: setLines, onTopic: t => setTopic(t), onStatus: setStatus,
      onError: setError, onResumed: ms => { t0.current = ms; }, analysers: (mic, out) => { an.current = { mic, out }; },
      onEnd: () => { setPhase('ending'); router.push(`/report/${id}`); },
    });
    exam.current = e;
    try { await e.start(); setPhase('live'); }
    catch (err: any) {
      exam.current = null; starting.current = false; setBusy(false);
      setError(err?.name === 'NotAllowedError' ? 'The microphone is blocked. Click the lock icon in the address bar, allow the microphone for this site, then try again.' : String(err?.message ?? err));
    }
  }, [id, durationMin, router]);

  const stop = () => { if (!confirm) { setConfirm(true); setTimeout(() => setConfirm(false), 4000); return; } setPhase('ending'); exam.current?.finish('stopped'); };

  if (phase === 'ready')
    return (
      <main className="mx-auto grid min-h-screen max-w-md place-items-center px-6 text-center">
        <div>
          <h1 className="text-xl font-medium text-[#d5d8dc]">{savedLines ? 'Resume the examination' : 'Examination room'}</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{savedLines
            ? `Your exam is still open and ${savedLines} lines are saved. The examiner will carry on from where you stopped. Keep the screen on.`
            : `Quiet room, headphones on. The examiner starts as soon as you enter. ${durationMin} minutes. The browser will ask for your microphone.`}</p>
          {error && <p role="alert" className="mt-4 text-sm text-[#d49a9a]">{error}</p>}
          <button onClick={begin} disabled={busy} className="mt-8 min-h-12 rounded-md border border-[#3a3e45] px-8 text-sm tracking-wide text-[#d5d8dc] transition-colors hover:bg-[#17191d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b9099]">{busy ? 'Connecting…' : savedLines ? 'Resume' : 'Enter the room'}</button>
        </div>
      </main>
    );

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col px-5 py-6">
      {mode === 'full' && (
        <header className="flex items-center justify-between text-sm text-muted-foreground">
          <span className="tnum">{mmss(elapsed)} <span className="opacity-50">/ {mmss(durationMin * 60000)}</span></span>
          <span className="max-w-[60%] truncate rounded border border-[#2a2d33] px-2.5 py-1 text-xs" title={topic}>{topic || 'Topic: not yet set'}</span>
        </header>
      )}
      <section className={mode === 'full' ? 'mt-4 flex flex-col items-center' : 'grid flex-1 place-items-center'}>
        <div className={mode === 'full' ? 'scale-75' : ''}><Indicator speaker={speaker} /></div>
        {mode === 'full' && <div className="-mt-4 w-full max-w-xl"><Waveform analysers={an} speaker={speaker} /></div>}
      </section>
      {mode === 'full' && (
        <section ref={scroller} aria-label="Live transcript" className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto border-t border-[#1c1f24] pt-4 pr-1 text-[15px] leading-relaxed">
          {lines.map(l => (
            <p key={l.seq} className={l.role === 'examiner' ? 'text-[#c9ccd1]' : 'text-[#8f949c]'}>
              <span className="mr-2 text-[11px] uppercase tracking-widest opacity-60">{l.role === 'examiner' ? 'Examiner' : 'You'}</span>{l.text}
            </p>
          ))}
        </section>
      )}
      <footer className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
        <span role="status" className="min-h-4">{error || (status && status !== 'Live' ? status : '')}</span>
        <button onClick={stop} aria-label={confirm ? 'Confirm: end the exam now' : 'End the exam'} disabled={phase === 'ending'}
          className="flex min-h-11 items-center gap-2 rounded-md px-3 text-[#8b9099] transition-colors hover:bg-[#17191d] hover:text-[#c9ccd1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8b9099]">
          <Square className="size-3.5" />{confirm ? 'Press again to end' : mode === 'full' ? 'End exam' : ''}
        </button>
      </footer>
    </main>
  );
}
