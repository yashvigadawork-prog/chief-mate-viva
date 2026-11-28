'use client';
import { GoogleGenAI, Modality } from '@google/genai';

import { ConnGuard } from './conn-guard';
import { isFreshStart, recap, saidMoveOn, waitingForCandidate, type RState } from './recap';
import { bareMoveOn, leakedCall, stripLeak } from './leak';

const MIC = { audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } };
const HIDDEN_PAUSE_MS = 45_000; // screen off for this long: close the voice connection instead of paying for silence; it resumes on return
const OUT_BOOST = 3; // about +9.5 dB on the examiner's voice

export type Speaker = 'examiner' | 'candidate';
export type Line = { seq: number; role: Speaker; text: string; kind?: string; ord: number };
export type Handlers = {
  onSpeaker: (s: Speaker) => void;
  onLines: (lines: Line[]) => void;           // full transcript so far
  onTopic: (topic: string, ord: number) => void;
  onStatus: (s: string) => void;
  onEnd: (why: 'finished' | 'time' | 'stopped') => void;
  onError: (msg: string) => void;
  onResumed?: (examStartedAt: number) => void; // the page reloaded mid-exam; the saved transcript was restored
  analysers: (mic: AnalyserNode, out: AnalyserNode) => void;
};

const b64 = (buf: ArrayBuffer) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true });

const INTERRUPT_AFTER_S = 75;  // examiner cuts in after this much continuous candidate speech
const SPEECH_RMS = 0.015;
const STALL_MS = 6000;
const DEAD_AIR_MS = 15_000; // the candidate finished speaking and the examiner has done nothing for this long: nudge it, then (another round) rebuild the connection

type NextCall = { id: string; out: any; cancelled: boolean; offered: boolean };
export class LiveExam {
  private session: any; private skip = 0; private state: RState = { asked: 0, total: 0, current: null };
  private micCtx!: AudioContext; private outCtx!: AudioContext; private stream!: MediaStream;
  private outGain!: GainNode; private nextAt = 0; private playing: AudioBufferSourceNode[] = [];
  private lines: Line[] = []; private seq = 0; private unsent: Line[] = []; private cur: Line | null = null;
  private ord = 0; private pendingKind: string | null = null; private stopped = false; private reconnects = 0;
  private startedAt = Date.now(); private micMuted = false; private speechRun = 0; private lastSpeech = 0;
  private guard = new ConnGuard(); private micAn!: AnalyserNode; private pcmNode!: AudioWorkletNode; private wake: any = null;
  private resumed = false; private paused = false; private reconnectPending = false; private hiddenTimer: any = null; private usage = { n: 0, prompt: 0, response: 0, total: 0, max: 0, last: null as any };
   private curRaw = ''; private leakDone = false; private feeding = false; private lastRealNext = 0; private nextCall: NextCall | null = null;
   private awaitNext = false; private idleSince = 0; private interrupts = new Map<number, number>(); private timers: any[] = []; private warned5 = false; private timeUp = false;
   private lastExaminer = 0; private deadStage = 0; private deadFor = 0; private toolBusy = false;

  private iid = Math.random().toString(36).slice(2); private chan: BroadcastChannel | null = null;

  constructor(private sessionId: string, private durationMin: number, private h: Handlers) {}

  // One examiner per exam. If this exam is opened in another tab or window, the older one goes silent instead of talking over the new one.
  private claim() {
    try { this.chan = new BroadcastChannel(`viva-${this.sessionId}`); this.chan.onmessage = e => { if (e.data?.iid !== this.iid) this.hush(); }; this.chan.postMessage({ iid: this.iid }); } catch { /* no BroadcastChannel: the in-page guard still applies */ }
  }
  private hush() {
    if (this.stopped) return; this.stopped = true;
    this.timers.forEach(clearInterval); clearTimeout(this.hiddenTimer); window.removeEventListener('pagehide', this.beacon); document.removeEventListener('visibilitychange', this.onVis);
    try { this.wake?.release?.(); } catch {}
    try { this.session?.close(); } catch {} this.session = null;
    this.stream?.getTracks().forEach(t => t.stop()); this.stopPlayback(); this.micCtx?.close(); this.outCtx?.close(); this.chan?.close();
    this.h.onError('This exam was opened in another window, so this one has stopped. Use the other window.');
  }

  async start() {
    this.claim();
    this.stream = await navigator.mediaDevices.getUserMedia(MIC);
    this.micCtx = new AudioContext(); this.outCtx = new AudioContext({ sampleRate: 24000 });
    await this.micCtx.audioWorklet.addModule('/worklets/pcm-capture.js');
    const src = this.micCtx.createMediaStreamSource(this.stream);
    const micAn = this.micCtx.createAnalyser(); micAn.fftSize = 1024; src.connect(micAn);
    const node = new AudioWorkletNode(this.micCtx, 'pcm-capture'); src.connect(node); this.micAn = micAn; this.pcmNode = node;
    this.outGain = this.outCtx.createGain(); const outAn = this.outCtx.createAnalyser(); outAn.fftSize = 1024;
    // The examiner's voice is quiet at gain 1. Boost it AFTER the meter (so the on-screen levels are unchanged) and limit the peaks so loud moments cannot distort.
    const boost = this.outCtx.createGain(); boost.gain.value = OUT_BOOST;
    const limiter = this.outCtx.createDynamicsCompressor(); limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.1;
    this.outGain.connect(outAn); outAn.connect(boost); boost.connect(limiter); limiter.connect(this.outCtx.destination);
    this.h.analysers(micAn, outAn);
    node.port.onmessage = e => {
      this.trackSpeech(new Int16Array(e.data));
      if (this.session && !this.micMuted) { try { this.session.sendRealtimeInput({ audio: { data: b64(e.data), mimeType: 'audio/pcm;rate=16000' } }); } catch {} }
    };
    this.timers.push(setInterval(() => this.tick(), 500), setInterval(() => this.flushToServer(), 4000));
    window.addEventListener('pagehide', this.beacon); document.addEventListener('visibilitychange', this.onVis);
    await this.lockScreen();
    await this.connect();
  }

  // ---------- phone lock, tab switches and reloads ----------
  private async lockScreen() { try { this.wake = await (navigator as any).wakeLock?.request('screen'); } catch { /* unsupported or refused: fine */ } }
  private onVis = () => {
    if (this.stopped) return;
    if (document.visibilityState === 'hidden') { this.flushCur(); this.flushToServer(); this.hiddenTimer = setTimeout(() => this.pause(), HIDDEN_PAUSE_MS); return; }
    clearTimeout(this.hiddenTimer); this.wakeUp();
  };
  private pause() {
    if (this.stopped || this.paused) return; this.paused = true; this.h.onStatus('Paused while the screen was off');
    const old = this.session; this.session = null; try { old?.close?.(); } catch {}
  }
  private async wakeUp() {
    await this.lockScreen();
    try { await this.outCtx.resume(); await this.micCtx.resume(); } catch {}
    if (this.stream.getAudioTracks().every(t => t.readyState === 'ended')) { // the phone took the microphone away
      try { this.stream = await navigator.mediaDevices.getUserMedia(MIC); const src = this.micCtx.createMediaStreamSource(this.stream); src.connect(this.micAn); src.connect(this.pcmNode); }
      catch { this.h.onError('The microphone stopped when the screen turned off. Press End exam, then enter again and allow the microphone. Your answers so far are saved.'); return; }
    }
    if (this.paused || (!this.session && !this.reconnectPending)) { this.paused = false; this.connect(); }
  }
  private hydrate(r: { turns: Line[]; startedAt: string; asked: number }) {
    this.lines = r.turns; this.seq = Math.max(0, ...r.turns.map(t => t.seq)); this.ord = r.asked; this.startedAt = new Date(r.startedAt).getTime(); this.resumed = true;
    this.h.onLines([...this.lines]); this.h.onResumed?.(this.startedAt);
  }
  // ---------- connection (with recovery) ----------
  private async connect(): Promise<void> {
    this.flushCur(); const g = this.guard.next(); // from here on, events from any older connection are ignored
    this.h.onStatus(this.reconnects ? 'Reconnecting…' : 'Connecting…');
    let tok: any;
    for (let a = 0; a < 3; a++) {
      const r = await fetch(`/api/sessions/${this.sessionId}/token?skip=${this.skip}`);
      tok = await r.json();
      if (r.ok) break;
      if (a === 2) return this.fail(tok.error ?? 'Could not get a voice token');
      await new Promise(r => setTimeout(r, 1500));
    }
    this.reconnectPending = false;
    if (tok.resume && !this.lines.length && !this.resumed) this.hydrate(tok.resume); // the page was reloaded mid-exam: take back what was already said
    const rs = tok.resume; this.state = { asked: rs?.asked ?? this.ord, total: tok.total ?? rs?.total ?? 0, current: rs?.current ?? null }; const fresh = isFreshStart(this.lines, !!rs);
    const ai = new GoogleGenAI({ apiKey: tok.token, httpOptions: { apiVersion: 'v1beta' } });
    try {
      const session = await ai.live.connect({
        model: tok.model,
        config: { responseModalities: [Modality.AUDIO] } as any,
        callbacks: {
          onopen: () => { if (this.guard.live(g)) this.h.onStatus('Live'); },
          onmessage: (m: any) => { if (this.guard.live(g)) this.onMessage(m); },
          onerror: (e: any) => this.onDrop(String(e?.message ?? 'connection error'), g),
          onclose: (e: any) => this.onDrop(String(e?.reason ?? 'closed'), g),
        },
      });
      if (!this.guard.live(g) || this.stopped) { try { session.close(); } catch {} return; } // a newer attempt took over while this one was connecting
      try { this.session?.close?.(); } catch {} // never keep an older connection beside the new one
      this.session = session;
      // The examiner's memory is rebuilt from the server every time. Google's saved-session handle is not trusted: after a refresh it once restarted the exam.
      if (fresh) this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: '[[SYSTEM]] The candidate is seated and the exam begins now.' }] }], turnComplete: true });
      else this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: recap(this.lines, this.state) }] }], turnComplete: !waitingForCandidate(this.lines) });
      this.resumed = false;
    } catch (e: any) { return this.onDrop(String(e?.message ?? e), g); }
  }
  private async onDrop(why: string, g: number) {
    if (this.stopped || this.paused || !this.guard.firstDrop(g)) return;
    const old = this.session; this.session = null; try { old?.close?.(); } catch {} // never leave the old connection talking
    if (++this.reconnects > 6) return this.fail((/quota/i.test(why) ? 'Google says the Gemini quota is used up. Check the plan and billing in Google AI Studio, or try again later. ' : '') + 'The connection kept dropping (' + why + '). Your transcript so far is saved.');
    if (/quota|rate|429|exhaust/i.test(why)) this.skip = Math.min(this.skip + 1, 4); // try the next key (the server ignores a number past the last key it has)
    this.reconnectPending = true;
    await new Promise(r => setTimeout(r, 1200 * this.reconnects));
    if (!this.stopped && !this.paused) this.connect();
  }
  private fail(msg: string) { this.h.onError(msg); this.flushToServer(); }

  // ---------- messages from the examiner ----------
  private async onMessage(m: any) {
    if (m.goAway) setTimeout(() => { if (!this.stopped) { this.session?.close?.(); } }, 500);
    if (m.usageMetadata) { const u = m.usageMetadata, t = this.usage; t.n++; t.prompt += u.promptTokenCount ?? 0; t.response += u.responseTokenCount ?? 0; t.total += u.totalTokenCount ?? 0; t.max = Math.max(t.max, u.totalTokenCount ?? 0); t.last = u; }
    const sc = m.serverContent;
    if (sc) {
      if (sc.interrupted) this.stopPlayback();
      for (const p of sc.modelTurn?.parts ?? []) if (p.inlineData?.data) { this.lastExaminer = Date.now(); this.play(unb64(p.inlineData.data)); }
      if (sc.inputTranscription?.text) this.addText('candidate', sc.inputTranscription.text);
      if (sc.outputTranscription?.text) { this.lastExaminer = Date.now(); this.addText('examiner', sc.outputTranscription.text); }
      if (sc.turnComplete) { this.flushCur(); this.micMuted = false; const last = this.lines[this.lines.length - 1]; this.awaitNext = !!last && last.role === 'examiner' && saidMoveOn(last.text); this.idleSince = Date.now(); }
    }
    const cancelled: string[] = m.toolCallCancellation?.ids ?? []; // the model dropped these calls because the candidate made a sound
    if (cancelled.length) { const n = this.nextCall; if (n && cancelled.includes(n.id)) { n.cancelled = true; if (!n.offered && n.out) { n.offered = true; this.offer(n.out, 'Your next_question call was cut off by an interruption, but it did run.'); } } }
    const calls = m.toolCall?.functionCalls;
    if (calls?.length) {
      this.awaitNext = false; this.toolBusy = true; this.lastExaminer = Date.now(); this.flushCur(); if (calls.some((c: any) => c.name === 'next_question' || c.name === 'start_question')) this.lastRealNext = Date.now();
      const responses = [];
      for (const c of calls) {
        let out: any = {};
        const nc: NextCall | null = c.name === 'next_question' ? (this.nextCall = { id: c.id, out: null, cancelled: false, offered: false }) : null; // registered first: a cancellation can arrive while the server works
        if (c.name === 'next_question') await this.flushToServer(); // the server judges "is the candidate stuck" from the saved transcript, so save it first
        try { out = await (await post(`/api/sessions/${this.sessionId}/tool`, { name: c.name, args: c.args })).json(); } catch { out = { error: 'tool failed' }; }
        if (nc) { nc.out = out; if (nc.cancelled && !nc.offered) { nc.offered = true; this.offer(out, 'Your next_question call was cut off by an interruption, but it did run.'); continue; } } // cancelled while the server was working
        if ((c.name === 'next_question' || c.name === 'start_question') && out.ord) { this.ord = out.ord; this.pendingKind = 'main'; this.h.onTopic(out.topic, out.ord); }
        if (c.name === 'request_nudge' && out.granted) this.pendingKind = 'nudge';
        if (c.name === 'end_exam') setTimeout(() => this.finish(this.timeUp ? 'time' : 'finished'), 6000); // let the closing line play
        responses.push({ id: c.id, name: c.name, response: { output: out } });
      }
      try { this.session?.sendToolResponse({ functionResponses: responses }); } catch {}
      this.toolBusy = false; this.lastExaminer = Date.now();
    }
  }

  // ---------- transcript ----------
  private addText(role: Speaker, text: string) {
    if (!this.cur || this.cur.role !== role) {
      this.flushCur();
      this.cur = { seq: ++this.seq, role, text: '', ord: this.ord, kind: role === 'examiner' ? (this.pendingKind ?? 'followup') : 'answer' };
      if (role === 'examiner') this.pendingKind = null;
      this.curRaw = ''; this.leakDone = false;
    }
    this.curRaw += text; this.cur.text = role === 'examiner' ? stripLeak(this.curRaw) : this.curRaw; this.emit();
    // The examiner wrote a command as text instead of making it, so nothing ran. Run it here, once per turn, and give the examiner the result.
    if (role === 'examiner' && !this.leakDone) { const c = leakedCall(this.curRaw); if (c) { this.leakDone = true; void this.runLeaked(c); } }
  }
  private async runLeaked(c: 'next_question' | 'end_exam') {
    if (this.stopped || Date.now() - this.lastRealNext < 4000) return; // a real call just ran: do not move on twice
    if (c === 'end_exam' && (this.timeUp || (this.state.total > 0 && this.ord >= this.state.total))) { setTimeout(() => this.finish(this.timeUp ? 'time' : 'finished'), 6000); return; }
    await this.feedNext('The command you just wrote as text did not run, so the exam software ran it for you.');
  }
  // Fetch the next planned main question ourselves and hand it to the examiner (used when the examiner wrote the command as text, or said "Next." and stopped).
  private async feedNext(why: string) {
    if (this.feeding || !this.session) return; this.feeding = true; this.awaitNext = false;
    try {
      this.flushCur(); await this.flushToServer();
      const out: any = await (await post(`/api/sessions/${this.sessionId}/tool`, { name: 'next_question', args: {} })).json();
      this.offer(out, why);
    } catch { /* the stall watchdog or the next turn tries again */ }
    finally { this.feeding = false; }
  }
  // Hand the examiner the result of a next_question call as a message (used when it never saw the real tool response).
  private offer(out: any, why: string) {
    if (this.stopped || !this.session) return;
    if (out.done) { this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: '[[SYSTEM]] All main questions are done. Give one short flat closing line and call end_exam.' }] }], turnComplete: true }); return; }
    if (out.stay) { this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: `[[SYSTEM]] ${out.note}` }] }], turnComplete: true }); return; } // too soon to leave this question: keep drilling it
    if (!out.ord) return;
    this.ord = out.ord; this.pendingKind = 'main'; this.h.onTopic(out.topic, out.ord);
    const slim = { ...out, excerpts: (out.excerpts ?? []).slice(0, 4).map((e: any) => ({ source: e.source, text: String(e.text).slice(0, 700) })) };
    this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: `[[SYSTEM]] ${why} Result of next_question: ${JSON.stringify(slim)}\nAsk THIS question now in your own words (say a flat "Next." first only if you have not just said it). Do not ask any other main question. Always make real function calls; never write a command as text.` }] }], turnComplete: true });
  }
  private flushCur() { if (this.cur?.text.trim()) { this.lines.push(this.cur); this.unsent.push(this.cur); } this.cur = null; this.emit(); }
  private emit() { this.h.onLines(this.cur ? [...this.lines, this.cur] : [...this.lines]); }
  private async flushToServer() {
    if (!this.unsent.length) return; const batch = this.unsent; this.unsent = [];
    try { const r = await post(`/api/sessions/${this.sessionId}/turns`, { turns: batch.map(l => ({ seq: l.seq, role: l.role, text: l.text, kind: l.kind, ord: l.ord })) }); if (!r.ok) throw 0; }
    catch { this.unsent = [...batch, ...this.unsent]; } // keep for the next try
  }
  private beacon = () => { if (this.cur) this.flushCur(); if (this.unsent.length) navigator.sendBeacon(`/api/sessions/${this.sessionId}/turns`, new Blob([JSON.stringify({ turns: this.unsent.map(l => ({ seq: l.seq, role: l.role, text: l.text, kind: l.kind, ord: l.ord })) })], { type: 'application/json' })); };

  // ---------- audio out ----------
  private play(pcm: Uint8Array) {
    const n = pcm.length >> 1; if (!n) return;
    const dv = new DataView(pcm.buffer, pcm.byteOffset, n * 2);
    this.awaitNext = false; const buf = this.outCtx.createBuffer(1, n, 24000); const ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = dv.getInt16(i * 2, true) / 32768;
    const s = this.outCtx.createBufferSource(); s.buffer = buf; s.connect(this.outGain);
    this.nextAt = Math.max(this.nextAt, this.outCtx.currentTime + 0.05); s.start(this.nextAt); this.nextAt += buf.duration;
    this.playing.push(s); s.onended = () => { this.playing = this.playing.filter(x => x !== s); };
  }
  private stopPlayback() { this.playing.forEach(s => { try { s.stop(); } catch {} }); this.playing = []; this.nextAt = 0; }

  // ---------- speaking state, time, interruptions ----------
  private trackSpeech(pcm: Int16Array) {
    let sum = 0; for (let i = 0; i < pcm.length; i++) sum += (pcm[i] / 32768) ** 2;
    const now = Date.now();
    if (Math.sqrt(sum / pcm.length) > SPEECH_RMS && !this.examinerSpeaking()) {
      if (now - this.lastSpeech > 1500) this.speechRun = now;   // new run after a pause
      this.lastSpeech = now;
    }
  }
  private examinerSpeaking() { return this.outCtx.currentTime < this.nextAt; }
  private tick() {
    this.h.onSpeaker(this.examinerSpeaking() ? 'examiner' : 'candidate');
    const now = Date.now(), el = (now - this.startedAt) / 60000;
    // Real barge-in: the examiner speaks over a long ramble (once per question, never before 75 s).
    if (this.speechRun && now - this.lastSpeech < 1500 && now - this.speechRun > INTERRUPT_AFTER_S * 1000 && (this.interrupts.get(this.ord) ?? 0) < 1 && this.session && !this.timeUp) {
      this.interrupts.set(this.ord, 1); this.speechRun = 0;
      try { this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: '[[SYSTEM]] The candidate has been talking continuously for over a minute. Cut in NOW, mid-sentence, irritated, and demand the point. One short sentence.' }] }], turnComplete: true }); } catch {}
    }
    if (!this.warned5 && el >= this.durationMin - 5 && this.session) { this.warned5 = true; try { this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: '[[SYSTEM]] Five minutes remain. Do not start a main question you cannot finish.' }] }], turnComplete: true }); } catch {} }
    if (!this.timeUp && el >= this.durationMin && this.session) { this.timeUp = true; try { this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: '[[SYSTEM]] Time is up. Give one short flat closing line and call end_exam now.' }] }], turnComplete: true }); } catch {} }
    // The examiner sometimes says "Next." and then stops without asking anything. If the room has been silent for a few seconds, tell it to carry on.
    if (this.awaitNext && now - this.idleSince > STALL_MS && this.lastSpeech < this.idleSince && !this.examinerSpeaking() && this.session && !this.timeUp) {
      this.awaitNext = false; const last = this.lines[this.lines.length - 1];
      if (last && bareMoveOn(last.text)) void this.feedNext('You said "Next." but did not ask the next question.'); // just "Next.": fetch it for the examiner instead of hoping it calls the function
      else try { this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: '[[SYSTEM]] You told the candidate to move on but have not asked the next question. Call next_question now and ask the new question. Do not wait for the candidate.' }] }], turnComplete: true }); } catch {}
    }
    // Dead air: the candidate stopped speaking and the examiner never replied (a stalled voice connection). Nudge once, then rebuild the connection from the saved transcript.
    if (this.lastSpeech > this.lastExaminer && !this.examinerSpeaking() && !this.toolBusy && !this.feeding && this.session && !this.timeUp && !this.stopped) {
      if (this.deadFor !== this.lastSpeech) { this.deadFor = this.lastSpeech; this.deadStage = 0; } // the candidate spoke again: start counting afresh
      const quiet = now - this.lastSpeech;
      if (this.deadStage === 0 && quiet > DEAD_AIR_MS) { this.deadStage = 1; try { this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: '[[SYSTEM]] The candidate has finished speaking and is waiting. Reply now: judge what was said and ask your next question.' }] }], turnComplete: true }); } catch {} }
      else if (this.deadStage === 1 && quiet > 2 * DEAD_AIR_MS) { this.deadStage = 2; this.flushCur(); void this.flushToServer(); this.h.onStatus('Reconnecting…'); try { this.session.close(); } catch {} } // onclose rebuilds it from the server
    }
    if (this.timeUp && el >= this.durationMin + 1.5) this.finish('time');
  }

  async finish(why: 'finished' | 'time' | 'stopped') {
    if (this.stopped) return; this.stopped = true;
    this.timers.forEach(clearInterval); clearTimeout(this.hiddenTimer); window.removeEventListener('pagehide', this.beacon); document.removeEventListener('visibilitychange', this.onVis);
    try { this.wake?.release?.(); } catch {}
    this.flushCur(); await this.flushToServer();
    if (this.usage.n) await post(`/api/sessions/${this.sessionId}/usage`, this.usage).catch(() => {});
    try { this.session?.close(); } catch {} this.chan?.close();
    this.stream?.getTracks().forEach(t => t.stop()); this.stopPlayback();
    this.micCtx?.close(); this.outCtx?.close();
    await post(`/api/sessions/${this.sessionId}/end`, {});
    this.h.onEnd(why);
  }
}
