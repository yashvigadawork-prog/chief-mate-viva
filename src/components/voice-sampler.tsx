'use client';
import { useRef, useState } from 'react';
import { GoogleGenAI, Modality } from '@google/genai';
import { Check, Loader2, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SAMPLE_LINE, VOICES } from '@/lib/voices';
import { cn } from '@/lib/utils';

export function VoiceSampler({ current }: { current: string }) {
  const [chosen, setChosen] = useState(current);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const ctx = useRef<AudioContext | null>(null);

  async function play(voice: string) {
    setErr(''); setBusy(voice);
    try {
      const r = await fetch(`/api/voice-sample?voice=${voice}`); const j = await r.json(); if (!r.ok) throw new Error(j.error);
      ctx.current ??= new AudioContext({ sampleRate: 24000 }); await ctx.current.resume();
      const ac = ctx.current; let at = ac.currentTime + 0.1; let session: any;
      const done = new Promise<void>(res => { (async () => {
        const ai = new GoogleGenAI({ apiKey: j.token, httpOptions: { apiVersion: 'v1beta' } });
        session = await ai.live.connect({ model: j.model, config: { responseModalities: [Modality.AUDIO] } as any, callbacks: {
          onmessage: (m: any) => {
            for (const p of m.serverContent?.modelTurn?.parts ?? []) if (p.inlineData?.data) {
              const bin = atob(p.inlineData.data), n = bin.length >> 1, buf = ac.createBuffer(1, n, 24000), ch = buf.getChannelData(0);
              for (let i = 0; i < n; i++) { const v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); ch[i] = (v > 32767 ? v - 65536 : v) / 32768; }
              const s = ac.createBufferSource(); s.buffer = buf; s.connect(ac.destination); at = Math.max(at, ac.currentTime); s.start(at); at += buf.duration;
            }
            if (m.serverContent?.turnComplete) res();
          }, onerror: () => res(), onclose: () => res() } });
        session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: `Say exactly this, and nothing else: ${SAMPLE_LINE}` }] }], turnComplete: true });
      })().catch(e => { setErr(String(e?.message ?? e)); res(); }); });
      await done; setTimeout(() => { try { session?.close(); } catch {} setBusy(''); }, Math.max(0, (at - ac.currentTime) * 1000) + 300);
    } catch (e: any) { setErr(String(e?.message ?? e)); setBusy(''); }
  }

  async function choose(name: string) {
    const r = await fetch('/api/voice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
    if (r.ok) setChosen(name); else setErr('Could not save the choice');
  }

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2">
        {VOICES.map(([name, style]) => (
          <div key={name} className={cn('flex items-center justify-between gap-3 rounded-xl border bg-white p-4', chosen === name && 'border-deep ring-2 ring-deep/25')}>
            <div><p className="font-serif text-xl text-navy">{name}</p><p className="text-xs text-muted-foreground">{style}</p></div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="min-h-10" disabled={!!busy} onClick={() => play(name)} aria-label={`Play ${name}`}>
                {busy === name ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
              </Button>
              <Button size="sm" className={cn('min-h-10', chosen === name ? 'bg-st-strong' : 'bg-navy')} onClick={() => choose(name)}>
                {chosen === name ? <><Check className="mr-1 size-4" />Selected</> : 'Use this'}
              </Button>
            </div>
          </div>))}
      </div>
      {err && <p role="alert" className="mt-4 text-sm text-destructive">{err}</p>}
    </div>
  );
}
