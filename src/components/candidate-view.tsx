'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Mic, Radio } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Rtc } from '@/lib/hl-rtc';

const WORDS: Record<string, string> = { prepare: 'The examiner is still preparing.', consent: 'Waiting for recording consent.', ready: 'Get ready. The next question is coming.', asking: 'The examiner is asking a question. Listen.', answering: 'Your turn: answer now.', between: 'The examiner is thinking. Wait for the next question.', followup_asking: 'A follow-up question is being asked. Listen.', followup_answering: 'Your turn: answer the follow-up.', review: 'The viva is finished. The examiner is now reviewing and scoring.', done: 'The viva is complete.' };

export function CandidateView({ id }: { id: string }) {
  const [st, setSt] = useState<any>(null); const [err, setErr] = useState(''); const [call, setCall] = useState(''); const rtc = useRef<Rtc | null>(null); const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => { let on = true; const tick = async () => { const r = await fetch(`/api/hl/${id}/state?view=candidate`); if (!on) return; if (r.ok) setSt(await r.json()); else setErr('Cannot reach the viva. Check your connection.'); }; tick(); const t = setInterval(tick, 1500); return () => { on = false; clearInterval(t); rtc.current?.stop(); }; }, [id]);
  async function consent() { await fetch(`/api/hl/${id}/consent`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: 'candidate' }) }); }
  async function joinCall() {
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      rtc.current = new Rtc(id, 'candidate', s, rs => { if (audio.current) { audio.current.srcObject = rs; audio.current.play().catch(() => {}); } }, setCall); rtc.current.start(); setCall('connecting'); }
    catch (e: any) { setErr(e?.name === 'NotAllowedError' ? 'Microphone blocked. Allow it in the address bar and try again.' : String(e?.message ?? e)); }
  }
  if (!st) return <p className="text-muted-foreground">{err || 'Connecting…'}</p>;
  const live = st.phase === 'answering' || st.phase === 'followup_answering';
  return (
    <div className="mx-auto max-w-xl space-y-5 text-center">
      <h1 className="text-3xl font-semibold text-navy">Candidate</h1>
      {!st.consent.candidate && st.phase !== 'done' && st.phase !== 'review' ? (
        <div className="rounded-xl border bg-white p-6 text-left"><h2 className="font-serif text-xl text-navy">Recording consent</h2>
          <p className="mt-2 text-sm text-muted-foreground">This practice viva will be audio-recorded and stored privately in your database for {''}the retention period you chose. A transcript and scores are kept permanently. The audio is transcribed on your own device, not sent to Google, unless AI scoring is separately switched on.</p>
          <Button className="mt-4 w-full bg-navy" onClick={consent}>I consent to being recorded</Button></div>
      ) : <p className="text-sm text-muted-foreground">Consent given{st.consent.examiner ? ' by both of you' : '; waiting for the examiner'}.</p>}
      <div className={`rounded-2xl border p-8 ${live ? 'border-deep bg-white ring-2 ring-deep/30' : 'bg-white'}`} role="status" aria-live="polite">
        <p className="font-serif text-2xl text-navy">{WORDS[st.phase] ?? ''}</p>
        {st.ord > 0 && st.phase !== 'review' && st.phase !== 'done' && <p className="mt-2 text-sm text-muted-foreground">Question {st.ord} of {st.total}</p>}
        {st.wording && <p className="mt-4 rounded-lg bg-accent/50 p-3 text-left">{st.wording}</p>}
        <p className="mt-4 inline-flex items-center gap-2 text-sm"><Radio className={`size-4 ${st.recording === 'on' ? 'text-destructive' : 'text-muted-foreground'}`} />{st.recording === 'on' ? 'Recording' : st.recording === 'paused' ? 'Recording paused' : st.recording === 'stopped' ? 'Recording stopped' : 'Not recording yet'}</p>
      </div>
      {st.arrangement === 'remote' && st.phase !== 'review' && st.phase !== 'done' && <div className="rounded-xl border bg-white p-4"><p className="text-sm">Audio call: <b>{call || 'not started'}</b></p>
        {!call && <Button className="mt-2 bg-navy" onClick={joinCall}><Mic className="mr-2 size-4" />Join the audio call</Button>}<audio ref={audio} autoPlay /><p className="mt-2 text-xs text-muted-foreground">Use headphones to avoid echo.</p></div>}
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      {st.phase === 'done' && <Link href={`/human/${id}/report`} className="text-deep underline">Open your report</Link>}
    </div>
  );
}
