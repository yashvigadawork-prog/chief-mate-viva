'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Eye, EyeOff, Loader2, Mic, Pause, Play, Radio, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Rtc } from '@/lib/hl-rtc';
import { cn } from '@/lib/utils';
import { blockersText, PHASE_TEXT, primaryFor, recLabel, startBlockers, timeText } from '@/lib/viva-ui';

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

  const Mark = ({ a, label, extra, primary }: { a: string; label: string; extra?: any; primary?: boolean }) => <Button size="lg" className={cn('h-14 w-full text-base', primary ? 'bg-navy hover:bg-deep' : '')} variant={primary ? 'default' : 'outline'} disabled={!!busy} onClick={() => control({ action: a, ...extra })}>{busy === a && <Loader2 className="mr-2 size-5 animate-spin" aria-hidden />}{label}</Button>;

  if (!st) return <p className="text-base text-muted-foreground">{err || 'Loading…'}</p>;
  const cur = st.current; const needRecorder = (st.recording === 'on' || st.recording === 'paused') && !R.current.full;
  const phase = st.phase; const live = st.recording === 'on'; const oneDevice = st.arrangement === 'one';
  const qList: any[] = st.questions ?? []; const next = qList.find(x => x.status !== 'asked'); const allAsked = qList.length > 0 && !next;
  const main = primaryFor(phase, { nextOrd: next?.ord ?? null, allAsked });
  const blockers = startBlockers({ examiner: st.consent.examiner, candidate: st.consent.candidate, micOn });
  const big = 'min-h-12 text-base';
  const copyLink = () => navigator.clipboard?.writeText(`${location.origin}/human/${id}/candidate`);
  const Step = ({ n, done, title, children }: { n: number; done: boolean; title: string; children: React.ReactNode }) => (
    <section className={cn('rounded-2xl border-2 bg-white p-4 shadow-sm', done ? 'border-[#a9d3bd]' : 'border-border')}>
      <h2 className="flex items-center gap-3 text-lg font-semibold text-navy"><span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full text-base font-bold', done ? 'bg-st-strong text-white' : 'bg-accent text-navy')}>{done ? '✓' : n}</span>{title}<span className="sr-only">{done ? ' (done)' : ' (not done yet)'}</span></h2>
      <div className="mt-2 text-base">{children}</div></section>);

  return (
    <div className="space-y-5 pb-44">
      <div className="sticky top-0 z-10 -mx-4 border-b bg-white/95 px-4 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3"><span role="status" className={cn('inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-base font-semibold', live ? 'bg-[#f6e3e3] text-st-weak' : 'bg-muted text-muted-foreground')}><Radio className="size-4" aria-hidden />{recLabel(st.recording)}</span>
            <span className="tnum text-lg font-semibold text-navy">{timeText(clock, st.durationMin)}</span>{pending > 0 && <span className="text-sm text-muted-foreground">saving audio ({pending})…</span>}</div>
          <div className="flex gap-2">
            {live && <Button variant="outline" className="min-h-11 text-base" onClick={() => control({ action: 'pause' })}><Pause className="mr-1.5 size-4" aria-hidden />Pause</Button>}
            {st.recording === 'paused' && <Button className="min-h-11 bg-navy text-base" onClick={() => control({ action: 'resume' })}><Play className="mr-1.5 size-4" aria-hidden />Resume</Button>}
            {phase !== 'consent' && <Button variant={covered ? 'default' : 'outline'} className={cn('min-h-11 text-base', covered && 'bg-navy')} onClick={() => { setCovered(c => !c); setTimeout(refresh, 50); }}>{covered ? <><Eye className="mr-1.5 size-4" aria-hidden />Show notes</> : <><EyeOff className="mr-1.5 size-4" aria-hidden />Hide notes</>}</Button>}
          </div></div></div>
      {err && <p role="alert" className="rounded-xl border border-destructive/40 bg-white p-3 text-base text-destructive">{err}</p>}
      {needRecorder && <div role="alert" className="rounded-xl border-2 border-brass/60 bg-[#fff6e0] p-4 text-base"><p className="font-semibold text-navy">The recorder stopped in this browser (the page was reloaded).</p><p className="mt-1">Audio before this point is kept. Press the button to carry on recording.</p><Button className={cn(big, 'mt-3 w-full bg-navy sm:w-auto sm:px-8')} onClick={() => control({ action: 'recorder_restart' })}>Restart the recorder</Button></div>}
      <audio ref={audioEl} autoPlay />

      {phase === 'consent' && <div className="space-y-4">
        <div><h1 className="text-3xl font-semibold text-navy">Before you start</h1><p className="mt-1 text-base text-muted-foreground">Three quick things, then the recording can begin. The viva is recorded so it can be scored afterwards.</p></div>
        <Step n={1} done={st.consent.examiner} title="The examiner agrees to be recorded">
          <p className="text-muted-foreground">The viva is audio-recorded and kept privately for the retention period. Only you and the candidate can hear it.</p>
          <Button className={cn(big, 'mt-3 w-full bg-navy sm:w-auto sm:px-8')} disabled={st.consent.examiner} onClick={() => consent('examiner')}>{st.consent.examiner ? 'Examiner has agreed' : 'I agree to be recorded'}</Button></Step>
        <Step n={2} done={st.consent.candidate} title="The candidate agrees to be recorded">
          {oneDevice
            ? <><p className="text-muted-foreground">Hand this device to the candidate. They tap the button below, then hand it back. {role === 'guest' ? 'A guest examiner cannot agree for the candidate, so the account owner must sign in on this device.' : ''}</p><Button className={cn(big, 'mt-3 w-full bg-navy sm:w-auto sm:px-8')} disabled={st.consent.candidate || role === 'guest'} onClick={() => consent('candidate')}>{st.consent.candidate ? 'Candidate has agreed' : 'Candidate: I agree to be recorded'}</Button></>
            : st.consent.candidate ? <p className="font-medium text-st-strong">The candidate has agreed.</p>
              : <><p className="text-muted-foreground">On the candidate&rsquo;s device, open this link and tap the agree button:</p><p className="mt-2 break-all rounded-lg bg-muted/50 p-3 text-sm">{typeof location !== 'undefined' ? location.origin : ''}/human/{id}/candidate</p>
                <Button variant="outline" className={cn(big, 'mt-2 w-full sm:w-auto sm:px-8')} onClick={copyLink}><Copy className="mr-2 size-4" aria-hidden />Copy the link</Button><p className="mt-2 text-sm text-muted-foreground" role="status">Waiting for the candidate…</p></>}</Step>
        <Step n={3} done={micOn} title={st.arrangement === 'remote' ? 'Allow the microphone and join the call' : 'Allow the microphone'}>
          <p className="text-muted-foreground">{st.arrangement === 'remote' ? 'Your voice and the candidate\'s are joined in one recording. Use headphones. The candidate taps "Join the audio call" on their page.' : st.arrangement === 'two' ? 'This device records the room, so put it where it can hear both of you.' : 'This device records both voices.'}</p>
          <Button variant={micOn ? 'outline' : 'default'} className={cn(big, 'mt-3 w-full sm:w-auto sm:px-8', !micOn && 'bg-navy')} disabled={micOn} onClick={enableMic}><Mic className="mr-2 size-4" aria-hidden />{micOn ? 'Microphone is ready' : 'Allow the microphone'}</Button>
          {st.arrangement === 'remote' && <p className="mt-2 text-base" role="status">Call: <b>{callState || 'waiting for the candidate'}</b></p>}</Step>
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-white/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(11,37,69,0.08)] backdrop-blur"><div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-base font-medium text-navy" role="status">{blockersText(blockers)}</p>
          <Button size="lg" className="h-14 bg-navy text-base hover:bg-deep sm:px-10" disabled={blockers.length > 0 || !!busy} onClick={() => control({ action: 'start_recording' })}>{busy === 'start_recording' ? <Loader2 className="mr-2 size-5 animate-spin" aria-hidden /> : <Radio className="mr-2 size-5" aria-hidden />}Start recording</Button></div></div>
      </div>}

      {phase !== 'consent' && st.recording !== 'off' && (<>
        <section className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
          <div className="space-y-4">
            <div className="rounded-2xl border-2 bg-white p-5 shadow-sm">
              <p className="text-sm font-medium text-brass">{cur ? `Question ${cur.ord} of ${st.total} · ${cur.topic}` : `Question ${Math.min(st.asked + 1, st.total)} of ${st.total}`}</p>
              <div className="mt-2 flex gap-1.5" aria-hidden>{qList.map(x => <span key={x.ord} className={cn('h-1.5 flex-1 rounded-full', x.status === 'asked' ? 'bg-deep' : 'bg-border')} />)}</div>
              <p className="mt-3 text-2xl font-medium leading-snug text-navy">{covered ? <span className="text-muted-foreground">Hidden</span> : cur ? cur.text : allAsked ? 'All the questions have been asked.' : 'Choose the next question.'}</p>
              <p className="mt-3 text-base text-muted-foreground" role="status">{phase === 'ready' && allAsked ? 'Tap "Finish the viva" when you are done.' : PHASE_TEXT[phase]}</p></div>

            {phase === 'ready' && <div className="rounded-2xl border bg-white p-4"><h3 className="text-lg font-semibold text-navy">{allAsked ? 'Questions asked' : 'Or choose a different question'}</h3>
              <div className="mt-2 grid gap-2">{qList.map(x => <Button key={x.ord} variant={x.status === 'asked' ? 'ghost' : 'outline'} className="h-auto min-h-12 justify-start whitespace-normal py-2 text-left text-base" disabled={!!busy} onClick={() => control({ action: 'question_start', ord: x.ord })}><span className="mr-2 font-semibold text-navy">{x.ord}.</span>{covered ? `Question ${x.ord}` : x.text}{x.status === 'asked' && <span className="ml-2 text-sm text-muted-foreground">(asked)</span>}</Button>)}</div>
              {covered && <p className="mt-2 text-sm text-muted-foreground">Questions are hidden while the notes are hidden. Tap Show notes to choose.</p>}</div>}
          </div>

          {covered ? (
            <div className="grid place-items-center rounded-2xl border-2 border-dashed bg-white p-8 text-center"><EyeOff className="size-10 text-muted-foreground" aria-hidden /><p className="mt-3 font-serif text-xl text-navy">The examiner notes are hidden</p><p className="mt-1 text-base text-muted-foreground">The answer guide, checklist, follow-ups and scores are not on this screen. Tap &ldquo;Show notes&rdquo; when only the examiner is looking.</p></div>
          ) : cur?.pack ? (
            <div className="space-y-4">
              <div className="rounded-2xl border bg-white p-4"><div className="flex items-center justify-between gap-3"><h3 className="text-lg font-semibold text-navy">Answer guide (private)</h3><Button variant="outline" className={big} onClick={() => setShow(s => ({ ...s, [cur.ord]: !s[cur.ord] }))}>{show[cur.ord] ? 'Hide' : 'Show'}</Button></div>
                {show[cur.ord] ? <div className="mt-3 space-y-3 text-base">
                  {[['model_answer', 'What a good answer says'], ['regulations', 'Rules and codes'], ['technical_details', 'Technical details'], ['common_mistakes', 'Common mistakes']].map(([k, t]) => cur.pack[k]?.length ? <div key={k}><h4 className="text-sm font-semibold text-navy">{t}</h4><ul className="mt-1 list-disc space-y-1 pl-5">{cur.pack[k].map((x: any, i: number) => <li key={i}>{x.text}</li>)}</ul></div> : null)}
                  <div><h4 className="text-sm font-semibold text-navy">How to mark</h4>{Object.entries(cur.pack.marking_guidance ?? {}).map(([k, v]) => <p key={k}><b className="capitalize">{k}:</b> {String(v)}</p>)}</div>
                  {cur.pack.performance_indicators?.length > 0 && <div><h4 className="text-sm font-semibold text-navy">What to look for</h4><ul className="mt-1 list-disc pl-5">{cur.pack.performance_indicators.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>}</div>
                  : <p className="mt-2 text-base text-muted-foreground">Tap Show if you need to look something up.</p>}</div>
              <div className="rounded-2xl border bg-white p-4"><h3 className="text-lg font-semibold text-navy">Tick the points the candidate makes</h3>
                <ul className="mt-2 space-y-2 text-base">{cur.pack.essential_points.map((p: any) => <li key={p.id}><label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg bg-muted/40 p-3"><input type="checkbox" className="mt-0.5 size-6 shrink-0" checked={cur.ticked.includes(p.id)} onChange={e => tick(p.id, e.target.checked)} /><span>{p.text}</span></label></li>)}</ul></div>
              <div className="rounded-2xl border bg-white p-4"><h3 className="text-lg font-semibold text-navy">Follow-up questions</h3>
                <p className="text-sm text-muted-foreground">{phase === 'between' ? 'Suggested ones cover the points not ticked yet. Tap one to ask it.' : 'You can ask a follow-up after the candidate has finished answering.'}</p>
                {[['Suggested for what was missed', cur.suggested, 'checklist'], ['All prepared follow-ups', cur.pack.follow_ups, 'prepared']].map(([t, list, src]: any) => list?.length ? <div key={t} className="mt-3"><h4 className="text-sm font-semibold text-navy">{t}</h4>
                  <ul className="mt-1 space-y-2">{list.map((f: any) => <li key={t + f.id}><Button variant="outline" className="h-auto min-h-12 w-full justify-start whitespace-normal py-2 text-left text-base" disabled={phase !== 'between' || !!busy} onClick={() => control({ action: 'followup_start', text: f.text, source: src })}>{f.text}</Button></li>)}</ul></div> : null)}
                <div className="mt-3 flex flex-col gap-2 sm:flex-row"><input value={custom} onChange={e => setCustom(e.target.value)} placeholder="Or type your own follow-up" className="h-12 flex-1 rounded-lg border px-3 text-base" /><Button disabled={phase !== 'between' || !custom.trim()} variant="outline" className={cn(big, 'sm:px-8')} onClick={async () => { await control({ action: 'followup_start', text: custom, source: 'custom' }); setCustom(''); }}>Ask it</Button></div>
                {cur.followups.length > 0 && <p className="mt-3 text-sm text-muted-foreground">Asked so far: {cur.followups.map((f: any) => f.text).join(' · ')}</p>}</div>
              <div className="rounded-2xl border bg-white p-4"><h3 className="text-lg font-semibold text-navy">Your comments on this question</h3>
                <textarea value={note} onChange={e => setNote(e.target.value)} onBlur={() => fetch(`/api/hl/${id}/control`, { method: 'POST', headers: J, body: JSON.stringify({ action: 'comment', ord: cur.ord, text: note }) })} rows={3} className="mt-2 w-full rounded-lg border p-3 text-base" placeholder="Anything to remember for scoring" /></div>
            </div>
          ) : <div className="rounded-2xl border bg-white p-6 text-base text-muted-foreground">The answer guide appears here once you start a question.</div>}
        </section>

        <details className="rounded-2xl border bg-white"><summary className="flex min-h-14 cursor-pointer items-center px-4 text-base font-semibold text-navy">More options</summary>
          <div className="space-y-3 border-t p-4">
            {(phase === 'asking' || phase === 'followup_asking') && <Mark a="next" label="Skip to the next question" />}
            {st.arrangement !== 'one' && <label className="flex min-h-12 cursor-pointer items-start gap-3 text-base"><input type="checkbox" className="mt-0.5 size-6 shrink-0" checked={st.showWording} onChange={e => fetch(`/api/hl/${id}/control`, { method: 'POST', headers: J, body: JSON.stringify({ action: 'show_wording', on: e.target.checked }) }).then(refresh)} /><span>Show the question wording on the candidate&rsquo;s screen<span className="block text-sm text-muted-foreground">Off by default, so the candidate only hears the question.</span></span></label>}
            {confirmEnd ? <Button variant="destructive" className={cn(big, 'w-full sm:w-auto sm:px-8')} onClick={() => control({ action: 'end_session' })}><Square className="mr-2 size-4" aria-hidden />Tap again to end the viva</Button> : <Button variant="outline" className={cn(big, 'w-full sm:w-auto sm:px-8')} onClick={() => { setConfirmEnd(true); setTimeout(() => setConfirmEnd(false), 4000); }}><Square className="mr-2 size-4" aria-hidden />End the viva</Button>}
          </div></details>

        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-white/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(11,37,69,0.08)] backdrop-blur"><div className="mx-auto max-w-6xl">
          {main ? <Mark a={main.action} label={main.label} extra={main.extra} primary />
            : allAsked && phase === 'ready' ? (confirmEnd ? <Button variant="destructive" size="lg" className="h-14 w-full text-base" onClick={() => control({ action: 'end_session' })}><Square className="mr-2 size-4" aria-hidden />Tap again to finish the viva</Button> : <Button size="lg" className="h-14 w-full bg-navy text-base hover:bg-deep" onClick={() => { setConfirmEnd(true); setTimeout(() => setConfirmEnd(false), 4000); }}><Check className="mr-2 size-5" aria-hidden />Finish the viva</Button>)
              : <p className="py-3 text-center text-base text-muted-foreground">Choose a question above.</p>}</div></div>
      </>)}
    </div>
  );
}
