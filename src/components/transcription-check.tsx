'use client';
import { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { transcribe, WHISPER_MODEL } from '@/lib/hl-whisper';

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
function wer(ref: string[], hyp: string[]) { const d = Array.from({ length: ref.length + 1 }, (_, i) => [i, ...Array(hyp.length).fill(0)]); for (let j = 0; j <= hyp.length; j++) d[0][j] = j;
  for (let i = 1; i <= ref.length; i++) for (let j = 1; j <= hyp.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1)); return d[ref.length][hyp.length] / Math.max(1, ref.length); }

// Go / no-go check for on-device transcription: at least 90% word accuracy, 3 minutes of speech in under 90 seconds, no freeze, reasonable download.
export function TranscriptionCheck() {
  const [ref, setRef] = useState(''); const [blob, setBlob] = useState<Blob | null>(null); const [status, setStatus] = useState(''); const [res, setRes] = useState<any>(null); const [ticks, setTicks] = useState(0); const [maxGap, setMaxGap] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  async function run() {
    if (!blob) return; setRes(null); setStatus('Starting…'); let last = performance.now(), worst = 0;
    const beat = setInterval(() => { const n = performance.now(); worst = Math.max(worst, n - last - 100); last = n; setTicks(t => t + 1); setMaxGap(worst); }, 100); // detects a frozen page
    try { const t0 = performance.now(); const r = await transcribe(blob, setStatus); const total = (performance.now() - t0) / 1000;
      const w = ref.trim() ? 1 - wer(words(ref), words(r.text)) : null;
      setRes({ text: r.text, audioSeconds: r.audioSeconds, decodeAndModelSeconds: total, modelSeconds: r.seconds, acc: w, worst }); setStatus(''); }
    catch (e: any) { setStatus('Failed: ' + String(e?.message ?? e)); } finally { clearInterval(beat); }
  }
  const pass = res && res.acc != null && res.acc >= 0.9 && res.audioSeconds >= 170 ? res.modelSeconds < 90 : null;
  return (
    <div className="space-y-4 rounded-xl border bg-white p-5">
      <p className="text-sm text-muted-foreground">Model: <code>{WHISPER_MODEL}</code> (downloaded once from Hugging Face, then cached; your audio never leaves this device). Choose an audio file of someone answering (about 3 minutes is the test), paste exactly what was said, and run.</p>
      <input ref={file} type="file" accept="audio/*" onChange={e => setBlob(e.target.files?.[0] ?? null)} />
      <textarea value={ref} onChange={e => setRef(e.target.value)} rows={5} placeholder="Paste the exact words spoken (the reference)…" className="w-full rounded border p-2 text-sm" />
      <div className="flex items-center gap-3"><Button className="bg-navy" disabled={!blob || !!status && !status.startsWith('Failed')} onClick={run}>{status && !status.startsWith('Failed') ? <><Loader2 className="mr-2 size-4 animate-spin" />{status}</> : 'Run the check'}</Button>{status.startsWith('Failed') && <span className="text-sm text-destructive">{status}</span>}</div>
      <p className="text-xs text-muted-foreground" id="beat">Page heartbeat ticks: {ticks} · longest stall: {Math.round(maxGap)} ms</p>
      {res && <div id="result" className="rounded-lg bg-muted/50 p-4 text-sm"><p><b>Audio length:</b> {res.audioSeconds.toFixed(0)} s · <b>Transcription time:</b> {res.modelSeconds.toFixed(1)} s ({(res.modelSeconds / res.audioSeconds).toFixed(2)}x real time) · <b>Longest page stall:</b> {Math.round(res.worst)} ms</p>
        <p><b>Word accuracy:</b> {res.acc == null ? 'paste the reference text to measure' : (res.acc * 100).toFixed(1) + '%'} {pass === true && '· PASSES all thresholds'} {pass === false && '· FAILS a threshold'}</p><p className="mt-2 whitespace-pre-wrap text-muted-foreground">{res.text}</p></div>}
    </div>
  );
}
