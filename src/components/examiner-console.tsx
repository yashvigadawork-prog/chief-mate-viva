'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, Mic, Pause, Play, Radio, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Rtc } from '@/lib/hl-rtc';
import { cn } from '@/lib/utils';

const mmss = (ms: number) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const MIME = typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
const J = { 'content-type': 'application/json' };

export function ExaminerConsole({ id, role }: { id: string; role: 'owner' | 'guest' }) {
  const router = useRouter();
  const [st, setSt] = useState<any>(null); const [covered, setCovered] = useState(false); const [err, setErr] = useState(''); const [busy, setBusy] = useState('');
  const [show, setShow] = useState<Record<number, boolean>>({}); const [custom, setCustom] = useState(''); const [note, setNote] = useState('');
  const [micOn, setMicOn] = useState(false); const [clock, setClock] = useState(0); const [pending, setPending] = useState(0); const [callState, setCallState] = useState(''); const [confirmEnd, setConfirmEnd] = useState(false);
  const R = useRef<any>({ base: 0, runStart: 0, acc: 0, paused: false, chunks: [] as Blob[], seq: 0, seg: null, up: 0 });
  const audioEl = useRef<HTMLAudioElement>(null); const rtc = useRef<Rtc | null>(null);
  const covRef = useRef(covered); covRef.current = covered;

  const recMs = () => R.current.base + R.current.acc + (R.current.paused || !R.current.runStart ? 0 : performance.now() - R.current.runStart);
  const refresh = useCallback(async () => {
    const r = await fetch(`/api/hl/${id}/state?view=examiner&covered=${covRef.current ? 1 : 0}`);
    if (r.ok) { const s = await r.json(); setSt(s); if (s.current?.comment !== undefined) setNote(n => n || s.current.comment); } else setErr(r.status === 403 ? 'Your access to this viva has ended.' : 'Connection problem. Retrying…');
  }, [id]);
  useEffect(() => { refresh(); const t = setInterval(refresh, 1500); return () => clearInterval(t); }, [refresh]);
  useEffect(() => { const t = setInterval(() => setClock(recMs()), 500); return () => clearInterval(t); }, []);
  useEffect(() => { setNote(st?.current?.comment ?? ''); }, [st?.current?.id]); // eslint-disable-line
  useEffect(() => { if (st?.phase === 'review') router.replace(`/human/${id}/review`); }, [st?.phase, id, router]);
  useEffect(() => () => { rtc.current?.stop(); }, []);

  // ---------- audio upload (retries until it succeeds, never silently drops) ----------
  const upload = useCallback(async (target: string, blob: Blob, seqStart = 0) => {
    for (let off = 0, seq = seqStart; off < blob.size; off += 2_500_000, seq++) {
      const piece = blob.slice(off, off + 2_500_000, blob.type); R.current.up++; setPending(R.current.up);
      for (let a = 0; a < 6; a++) { try { const r = await fetch(`/api/hl/${id}/audio?segment=${target}&part=${st?.recPart ?? 0}&seq=${seq}`, { method: 'POST', headers: { 'content-type': blob.type || 'audio/webm' }, body: piece }); if (r.ok) break; } catch {} await new Promise(r => setTimeout(r, 1500 * (a + 1))); }
      R.current.up--; setPending(R.current.up);
    }
  }, [id, st?.recPart]);
  const flushFull = useCallback(async () => { const c = R.current.chunks.splice(0); if (!c.length) return; await upload('full', new Blob(c, { type: MIME || 'audio/webm' }), R.current.seq++); }, [upload]);

  // ---------- microphone, optional remote mix, recorders ----------
  async function enableMic() {
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      let rec = mic;
      if (st.arrangement === 'remote') {
        const ctx = new AudioContext(); const dest = ctx.createMediaStreamDestination(); ctx.createMediaStreamSource(mic).connect(dest); R.current.ctx = ctx; R.current.dest = dest; rec = dest.stream;
        rtc.current = new Rtc(id, 'examiner', mic, rs => { if (audioEl.current) { audioEl.current.srcObject = rs; audioEl.current.play().catch(() => {}); } ctx.createMediaStreamSource(rs).connect(dest); }, setCallState); rtc.current.start();
      }
      R.current.mic = mic; R.current.rec = rec; setMicOn(true);
    } catch (e: any) { setErr(e?.name === 'NotAllowedError' ? 'Microphone blocked. Allow it in the address bar and press Enable microphone again.' : String(e?.message ?? e)); }
  }
  function startFull() {
    const r = new MediaRecorder(R.current.rec, MIME ? { mimeType: MIME, audioBitsPerSecond: 32000 } : undefined);
    r.ondataavailable = e => { if (e.data.size) R.current.chunks.push(e.data); };
    r.start(5000); R.current.full = r; R.current.base = st.recPart > 0 ? st.lastMs : 0; R.current.acc = 0; R.current.runStart = performance.now(); R.current.paused = false; R.current.seq = 0;
    R.current.flusher = setInterval(flushFull, 15000);
  }
  function swapSegment(closedId?: number, openId?: number) {
    const cur = R.current.seg;
    if (cur) { R.current.seg = null; const parts: Blob[] = []; cur.rec.ondataavailable = (e: BlobEvent) => parts.push(e.data); cur.rec.onstop = () => upload(String(cur.id), new Blob(parts, { type: MIME || 'audio/webm' })); try { cur.rec.stop(); } catch {} }
    if (openId) { const rec = new MediaRecorder(R.current.rec, MIME ? { mimeType: MIME, audioBitsPerSecond: 32000 } : undefined); rec.start(); R.current.seg = { id: openId, rec }; }
  }
  async function stopAll() { clearInterval(R.current.flusher); try { R.current.full?.stop(); } catch {} await new Promise(r => setTimeout(r, 400)); await flushFull(); R.current.mic?.getTracks().forEach((t: MediaStreamTrack) => t.stop()); }

  async function control(b: any) {
    setBusy(b.action); setErr('');
    const r = await fetch(`/api/hl/${id}/control`, { method: 'POST', headers: J, body: JSON.stringify({ ms: recMs(), ...b }) }); const j = await r.json();
    if (!r.ok) { setErr(j.error); setBusy(''); return j; }
    if (b.action === 'start_recording' || b.action === 'recorder_restart') { if (!R.current.rec) await enableMic(); startFull(); }
    if (b.action === 'pause') { R.current.full?.pause(); R.current.seg?.rec.pause(); R.current.acc += performance.now() - R.current.runStart; R.current.paused = true; }
    if (b.action === 'resume') { R.current.full?.resume(); R.current.seg?.rec.resume(); R.current.runStart = performance.now(); R.current.paused = false; }
    if ('closedSegmentId' in j || 'openSegmentId' in j) swapSegment(j.closedSegmentId, j.openSegmentId);
    setSt((s: any) => ({ ...s, ...j.state })); setBusy('');
    if (j.ended) { await stopAll(); while (R.current.up > 0) await new Promise(r => setTimeout(r, 400)); router.replace(`/human/${id}/review`); }
    return j;
  }
  const consent = (r: string) => fetch(`/api/hl/${id}/consent`, { method: 'POST', headers: J, body: JSON.stringify({ role: r }) }).then(async x => { if (!x.ok) setErr((await x.json()).error); refresh(); });
  async function tick(pointId: string, on: boolean) { await fetch(`/api/hl/${id}/control`, { method: 'POST', headers: J, body: JSON.stringify({ action: 'tick', pointId, on }) }); refresh(); }

  if (!st) return <p className="text-muted-foreground">{err || 'Loading…'}</p>;
  const cur = st.current; const needRecorder = (st.recording === 'on' || st.recording === 'paused') && !R.current.full;
  const phase = st.phase; const live = st.recording === 'on'; const oneDevice = st.arrangement === 'one';
  const Mark = ({ a, label, extra, primary }: { a: string; label: string; extra?: any; primary?: boolean }) => <Button size="lg" className={cn('h-14 text-base', primary ? 'bg-navy hover:bg-deep' : '')} variant={primary ? 'default' : 'outline'} disabled={!!busy} onClick={() => control({ action: a, ...extra })}>{busy === a && <Loader2 className="mr-2 size-4 animate-spin" />}{label}</Button>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-3">
        <div className="flex items-center gap-3"><span className={cn('inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium', live ? 'bg-[#f6e3e3] text-st-weak' : 'bg-muted text-muted-foreground')}><Radio className="size-4" />{live ? 'REC' : st.recording === 'paused' ? 'PAUSED' : st.recording === 'stopped' ? 'STOPPED' : 'NOT RECORDING'}</span>
          <span className="tnum text-lg font-semibold text-navy">{mmss(clock)}</span>{pending > 0 && <span className="text-xs text-muted-foreground">saving audio ({pending})…</span>}</div>
        <div className="flex flex-wrap gap-2">
          {live && <Button variant="outline" onClick={() => control({ action: 'pause' })}><Pause className="mr-1 size-4" />Pause</Button>}
          {st.recording === 'paused' && <Button variant="outline" onClick={() => control({ action: 'resume' })}><Play className="mr-1 size-4" />Resume</Button>}
          <Button variant={covered ? 'default' : 'outline'} className={covered ? 'bg-navy' : ''} onClick={() => { setCovered(c => !c); setTimeout(refresh, 50); }}>{covered ? <><Eye className="mr-1 size-4" />Reveal examiner notes</> : <><EyeOff className="mr-1 size-4" />Cover</>}</Button>
        </div></div>
      {err && <p role="alert" className="rounded-lg border border-destructive/40 bg-white p-3 text-sm text-destructive">{err}</p>}
      {needRecorder && <div className="rounded-lg border border-brass/50 bg-[#fff6e0] p-3 text-sm">The recorder is not running in this browser (the page was reloaded). Audio before this point is kept. <Button size="sm" className="ml-2 bg-navy" onClick={() => control({ action: 'recorder_restart' })}>Restart recorder</Button></div>}
      <audio ref={audioEl} autoPlay />

      {phase === 'consent' && <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border bg-white p-5"><h2 className="font-serif text-xl text-navy">1. Examiner consent</h2><p className="mt-1 text-sm text-muted-foreground">The viva is audio-recorded and kept privately for {''}the retention period. Only you and the candidate can hear it.</p>
          <Button className="mt-3 bg-navy" disabled={st.consent.examiner} onClick={() => consent('examiner')}>{st.consent.examiner ? 'Examiner consented' : 'I consent to being recorded'}</Button></div>
        <div className="rounded-xl border bg-white p-5"><h2 className="font-serif text-xl text-navy">2. Candidate consent</h2>
          {oneDevice ? <><p className="mt-1 text-sm text-muted-foreground">One device: pass it to the candidate to tap consent. {role === 'guest' ? 'A guest examiner cannot consent for the candidate, so the account owner must sign in on this device.' : ''}</p><Button className="mt-3 bg-navy" disabled={st.consent.candidate || role === 'guest'} onClick={() => consent('candidate')}>{st.consent.candidate ? 'Candidate consented' : 'Candidate: I consent to being recorded'}</Button></>
            : <p className="mt-1 text-sm text-muted-foreground">{st.consent.candidate ? 'Candidate has consented.' : <>Waiting. The candidate opens <b className="break-all">{typeof location !== 'undefined' ? location.origin : ''}/human/{id}/candidate</b> on their device and taps consent.</>}</p>}</div>
        <div className="rounded-xl border bg-white p-5 md:col-span-2"><h2 className="font-serif text-xl text-navy">3. Microphone{st.arrangement === 'remote' ? ' and call' : ''}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{st.arrangement === 'remote' ? 'Your microphone and the candidate\'s are joined in one recording. Use headphones. The candidate presses "Join the audio call" on their page.' : st.arrangement === 'two' ? 'This device records the room, so place it where it hears both of you.' : 'This device records both voices.'}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3"><Button variant="outline" disabled={micOn} onClick={enableMic}><Mic className="mr-2 size-4" />{micOn ? 'Microphone ready' : 'Enable microphone'}</Button>
            {st.arrangement === 'remote' && <span className="text-sm">Call: <b>{callState || 'waiting for candidate'}</b></span>}
            <Button className="bg-navy" disabled={!micOn || !st.consent.candidate || !st.consent.examiner || !!busy} onClick={() => control({ action: 'start_recording' })}>Start recording</Button></div></div>
      </section>}

      {phase !== 'consent' && st.recording !== 'off' && (
        <section className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
          <div className="space-y-4">
            <div className="rounded-xl border bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-brass">{cur ? `Question ${cur.ord} of ${st.total} · ${cur.topic}` : 'Between questions'}</p>
              <p className="mt-1 text-xl font-medium text-navy">{covered ? <span className="text-muted-foreground">Covered</span> : cur ? cur.text : 'Choose the next question below.'}</p>
              <p className="mt-2 text-sm text-muted-foreground">{({ ready: 'Ready.', asking: 'You are asking the question.', answering: 'Candidate is answering.', between: 'Answer finished. Ask a follow-up or move on.', followup_asking: 'You are asking a follow-up.', followup_answering: 'Candidate is answering the follow-up.' } as any)[phase]}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {phase === 'asking' && <><Mark a="answer_start" label="Candidate starts answering" primary /><Mark a="next" label="Skip to next question" /></>}
                {phase === 'answering' && <Mark a="answer_end" label="Candidate finished answering" primary />}
                {phase === 'between' && <><Mark a="next" label="Next question" primary /></>}
                {phase === 'followup_asking' && <><Mark a="answer_start" label="Candidate starts answering" primary /></>}
                {phase === 'followup_answering' && <Mark a="answer_end" label="Candidate finished answering" primary />}
              </div></div>
            {phase === 'ready' && <div className="rounded-xl border bg-white p-5"><h3 className="font-serif text-lg text-navy">Ask the next question</h3>
              <div className="mt-2 grid gap-2">{(st.questions ?? []).map((x: any) => <Button key={x.ord} variant={x.status === 'asked' ? 'ghost' : 'outline'} className="h-auto justify-start whitespace-normal py-2 text-left" disabled={!!busy} onClick={() => control({ action: 'question_start', ord: x.ord })}><span className="mr-2 font-semibold text-navy">{x.ord}.</span>{covered ? `Question ${x.ord}` : x.text}{x.status === 'asked' && <span className="ml-2 text-xs text-muted-foreground">(asked)</span>}</Button>)}</div>
              {covered && <p className="mt-2 text-xs text-muted-foreground">Questions are hidden while covered. Press Reveal to choose.</p>}</div>}
            <div className="flex flex-wrap gap-2">{(confirmEnd ? <Button variant="destructive" onClick={() => control({ action: 'end_session' })}><Square className="mr-1 size-4" />Confirm: end the viva</Button> : <Button variant="outline" onClick={() => { setConfirmEnd(true); setTimeout(() => setConfirmEnd(false), 4000); }}><Square className="mr-1 size-4" />End the viva</Button>)}
              {st.arrangement !== 'one' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.showWording} onChange={e => fetch(`/api/hl/${id}/control`, { method: 'POST', headers: J, body: JSON.stringify({ action: 'show_wording', on: e.target.checked }) }).then(refresh)} />Show question wording on candidate's screen</label>}</div>
          </div>

          {covered ? (
            <div className="grid place-items-center rounded-xl border-2 border-dashed bg-white p-10 text-center"><EyeOff className="size-10 text-muted-foreground" /><p className="mt-3 font-serif text-xl text-navy">Examiner notes are covered</p><p className="mt-1 text-sm text-muted-foreground">The reference pack, checklist, follow-ups and scores are not on this screen. Press Reveal when only the examiner is looking.</p></div>
          ) : cur?.pack ? (
            <div className="space-y-4">
              <div className="rounded-xl border bg-white p-5"><div className="flex items-center justify-between"><h3 className="font-serif text-xl text-navy">Reference pack (private)</h3><Button size="sm" variant="outline" onClick={() => setShow(s => ({ ...s, [cur.ord]: !s[cur.ord] }))}>{show[cur.ord] ? 'Hide reference' : 'Show reference'}</Button></div>
                {show[cur.ord] ? <div className="mt-3 space-y-3 text-sm">
                  {[['model_answer', 'Model answer'], ['regulations', 'Regulations and codes'], ['technical_details', 'Technical details'], ['common_mistakes', 'Common mistakes']].map(([k, t]) => cur.pack[k]?.length ? <div key={k}><h4 className="text-xs font-semibold uppercase tracking-wider text-brass">{t}</h4><ul className="mt-1 list-disc space-y-1 pl-5">{cur.pack[k].map((x: any, i: number) => <li key={i}>{x.text}</li>)}</ul></div> : null)}
                  <div><h4 className="text-xs font-semibold uppercase tracking-wider text-brass">Marking guidance</h4>{Object.entries(cur.pack.marking_guidance ?? {}).map(([k, v]) => <p key={k}><b className="capitalize">{k}:</b> {String(v)}</p>)}</div>
                  {cur.pack.performance_indicators?.length > 0 && <div><h4 className="text-xs font-semibold uppercase tracking-wider text-brass">Performance indicators</h4><ul className="mt-1 list-disc pl-5">{cur.pack.performance_indicators.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>}</div>
                  : <p className="mt-2 text-sm text-muted-foreground">Hidden until you choose to show it.</p>}</div>
              <div className="rounded-xl border bg-white p-5"><h3 className="font-serif text-lg text-navy">Essential points: tick what the candidate said</h3>
                <ul className="mt-2 space-y-2 text-sm">{cur.pack.essential_points.map((p: any) => <li key={p.id}><label className="flex items-start gap-2"><input type="checkbox" className="mt-1 size-4" checked={cur.ticked.includes(p.id)} onChange={e => tick(p.id, e.target.checked)} /><span>{p.text}</span></label></li>)}</ul></div>
              <div className="rounded-xl border bg-white p-5"><h3 className="font-serif text-lg text-navy">Follow-up questions</h3>
                <p className="text-xs text-muted-foreground">Suggested ones test the essential points not yet ticked. {phase !== 'between' && 'Available after you press "Candidate finished answering".'}</p>
                {[['Suggested for what was missed', cur.suggested, 'checklist'], ['All prepared follow-ups', cur.pack.follow_ups, 'prepared']].map(([t, list, src]: any) => list?.length ? <div key={t} className="mt-3"><h4 className="text-xs font-semibold uppercase tracking-wider text-brass">{t}</h4>
                  <ul className="mt-1 space-y-1">{list.map((f: any) => <li key={t + f.id}><Button variant="outline" className="h-auto w-full justify-start whitespace-normal py-2 text-left text-sm" disabled={phase !== 'between' || !!busy} onClick={() => control({ action: 'followup_start', text: f.text, source: src })}>{f.text}</Button></li>)}</ul></div> : null)}
                <div className="mt-3 flex gap-2"><input value={custom} onChange={e => setCustom(e.target.value)} placeholder="Or type your own follow-up…" className="h-10 flex-1 rounded border px-3 text-sm" /><Button disabled={phase !== 'between' || !custom.trim()} variant="outline" onClick={async () => { await control({ action: 'followup_start', text: custom, source: 'custom' }); setCustom(''); }}>Ask</Button></div>
                {cur.followups.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Asked so far: {cur.followups.map((f: any) => f.text).join(' · ')}</p>}</div>
              <div className="rounded-xl border bg-white p-5"><h3 className="font-serif text-lg text-navy">Your comments on this question</h3>
                <textarea value={note} onChange={e => setNote(e.target.value)} onBlur={() => fetch(`/api/hl/${id}/control`, { method: 'POST', headers: J, body: JSON.stringify({ action: 'comment', ord: cur.ord, text: note }) })} rows={3} className="mt-2 w-full rounded border p-2 text-sm" placeholder="Anything to remember for scoring…" /></div>
            </div>
          ) : <div className="rounded-xl border bg-white p-6 text-sm text-muted-foreground">The reference pack appears here once you start a question.</div>}
        </section>)}
    </div>
  );
}
