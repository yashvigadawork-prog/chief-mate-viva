'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Wave } from '@/components/maritime';
import { transcribe } from '@/lib/hl-whisper';
import { cn } from '@/lib/utils';

const J = { 'content-type': 'application/json' };
const KIND: Record<string, string> = { question: 'Question asked', answer: 'Candidate answer', followup_q: 'Follow-up asked', followup_a: 'Follow-up answer' };
const t = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const Scale = ({ v, on }: { v?: number; on: (n: number) => void }) => <div className="flex gap-1" role="radiogroup">{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={v === n} onClick={() => on(n)} className={cn('size-10 rounded-lg border text-base font-semibold transition-colors', v === n ? 'border-deep bg-navy text-white' : 'bg-white hover:bg-accent')}>{n}</button>)}</div>;

function Segment({ id, s, locked, reload }: { id: string; s: any; locked: boolean; reload: () => void }) {
  const [text, setText] = useState(s.transcript ?? ''); const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  useEffect(() => setText(s.transcript ?? ''), [s.transcript]);
  const patch = async (b: any) => { const r = await fetch(`/api/hl/${id}/segment`, { method: 'PATCH', headers: J, body: JSON.stringify({ segmentId: s.id, ...b }) }); if (!r.ok) setErr((await r.json()).error); reload(); };
  async function run() {
    setBusy('Loading audio…'); setErr('');
    try { const a = await fetch(`/api/hl/${id}/audio?segment=${s.id}`); if (!a.ok) throw new Error('No audio for this segment'); const r = await transcribe(await a.blob(), setBusy);
      // The model sometimes writes a stock phrase for silence; treat a short silent clip like that as "no speech".
      const stock = /^(you|thank you|thanks|bye|thanks for watching)\.?$/i.test(r.text.trim()) && r.audioSeconds < 6;
      setBusy(''); await patch({ transcript: stock ? '' : r.text, machine: true }); if (stock) setErr('No speech detected in this clip.'); }
    catch (e: any) { setErr(String(e?.message ?? e)); setBusy(''); }
  }
  return (
    <div className="rounded-lg border bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-medium text-navy">{KIND[s.kind]} <span className="tnum text-xs text-muted-foreground">{t(s.start_ms)}–{s.end_ms != null ? t(s.end_ms) : '…'}</span></span>
        <label className="flex items-center gap-1 text-xs">Speaker
          <select disabled={locked} value={s.speaker} onChange={e => patch({ speaker: e.target.value })} className="rounded border px-1 py-0.5"><option value="examiner">Examiner</option><option value="candidate">Candidate</option></select>
          <span className="text-muted-foreground">({s.speaker_source === 'manual' ? 'set by you' : 'automatic from your markers'})</span></label></div>
      {s.has_audio ? <audio controls preload="none" className="mt-2 h-9 w-full" src={`/api/hl/${id}/audio?segment=${s.id}`} /> : <p className="mt-2 text-xs text-muted-foreground">No audio saved for this segment.</p>}
      <textarea disabled={locked} value={text} onChange={e => setText(e.target.value)} onBlur={() => text !== (s.transcript ?? '') && patch({ transcript: text })} rows={Math.max(2, Math.min(8, Math.ceil(text.length / 90)))} placeholder="No transcript yet. Use “Transcribe on this device”, or type it." className="mt-2 w-full rounded border p-2 text-sm" />
      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
        {s.transcript_status === 'machine' && <span className="rounded bg-[#fff6e0] px-2 py-0.5 text-[#7a5a14]">Machine-made, not verified</span>}{s.transcript_status === 'edited' && <span className="rounded bg-accent px-2 py-0.5">Edited by you</span>}
        <Button size="sm" variant="outline" disabled={locked || !!busy || !s.has_audio} onClick={run}>{busy ? <><Loader2 className="mr-1 size-3 animate-spin" />{busy}</> : 'Transcribe on this device'}</Button>
        <label className="flex items-center gap-1"><input type="checkbox" disabled={locked || !text.trim()} checked={s.reviewed} onChange={e => patch({ reviewed: e.target.checked })} />I have checked this against the audio</label>
        {err && <span className="text-destructive">{err}</span>}</div>
    </div>
  );
}

function AiBox({ id, ord, label, onDone }: { id: string; ord: number | null; label: string; onDone: () => void }) {
  const [pv, setPv] = useState<any>(null); const [ok, setOk] = useState(false); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const call = async (b: any) => { const r = await fetch(`/api/hl/${id}/ai`, { method: 'POST', headers: J, body: JSON.stringify({ ord, ...b }) }); return { ok: r.ok, j: await r.json() }; };
  async function preview() { setErr(''); const r = await call({ action: 'preview' }); if (!r.ok) setErr(r.j.error); else setPv(r.j); }
  async function send() { setBusy(true); const r = await call({ action: 'send', consent: true, hash: pv.hash }); setBusy(false); if (!r.ok) setErr(r.j.error); else { setPv(null); onDone(); } }
  return (<div className="mt-2">
    {!pv && <Button size="sm" variant="outline" onClick={preview}><Sparkles className="mr-1 size-4" />{label}</Button>}
    {err && <p role="alert" className="mt-1 text-xs text-destructive">{err}</p>}
    {pv && <div className="mt-2 rounded-lg border-2 border-brass/50 bg-[#fffaf0] p-3 text-sm"><p className="font-semibold text-navy">This exact text will be sent to Google for AI processing:</p><p className="text-xs text-muted-foreground">{pv.note}</p>
      <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-white p-2 text-xs">{pv.text}</pre>
      <label className="mt-2 flex items-start gap-2"><input type="checkbox" className="mt-1" checked={ok} onChange={e => setOk(e.target.checked)} />I agree to send this text to Google. The suggestions will not become scores unless I confirm them.</label>
      <div className="mt-2 flex gap-2"><Button size="sm" className="bg-navy" disabled={!ok || busy} onClick={send}>{busy ? 'Sending…' : 'Send and get suggestions'}</Button><Button size="sm" variant="ghost" onClick={() => setPv(null)}>Cancel</Button></div></div>}</div>);
}

export function HumanReview({ id, role }: { id: string; role: 'owner' | 'guest' }) {
  const router = useRouter(); const [d, setD] = useState<any>(null); const [sc, setSc] = useState<Record<string, any>>({}); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(''); const [t2, setT2] = useState<Record<string, number>>({}); const [t2c, setT2c] = useState('');
  const load = useCallback(async () => { const r = await fetch(`/api/hl/${id}/review`); if (r.ok) setD(await r.json()); }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!d) return; const s: any = {}; for (const q of d.qs) { s[q.ord] = s[q.ord] ?? { scores: {}, reasons: {}, comment: q.examiner_comment ?? '' }; for (const x of d.scores.filter((x: any) => x.session_question_id === q.id)) s[q.ord].scores[x.category_key] = x.score; } setSc(p => ({ ...s, ...Object.fromEntries(Object.entries(p).map(([k, v]: any) => [k, { ...s[k], ...v, scores: { ...s[k]?.scores, ...v.scores } }])) })); const t: any = {}; for (const x of d.t2) t[x.category_key] = x.score; setT2(p => ({ ...t, ...p })); }, [d?.scores, d?.qs, d?.t2]); // eslint-disable-line
  useEffect(() => { if (d?.h?.overall_comment) setT2c(c => c || d.h.overall_comment); }, [d?.h?.overall_comment]);
  if (!d) return <p className="text-muted-foreground">Loading…</p>;
  const t1 = d.cats.filter((c: any) => c.tier === 1), t2c_ = d.cats.filter((c: any) => c.tier === 2); const locked = d.h.session_status === 'completed';
  async function saveQ(q: any) { setBusy('q' + q.ord); setMsg(''); const r = await fetch(`/api/hl/${id}/scores`, { method: 'POST', headers: J, body: JSON.stringify({ kind: 'tier1', ord: q.ord, ...sc[q.ord] }) }); const j = await r.json(); setMsg(r.ok ? `Question ${q.ord} scores saved.` : j.error); setBusy(''); load(); }
  async function saveT2() { setBusy('t2'); setMsg(''); const r = await fetch(`/api/hl/${id}/scores`, { method: 'POST', headers: J, body: JSON.stringify({ kind: 'tier2', scores: t2, comment: t2c }) }); const j = await r.json(); setMsg(r.ok ? 'Overall scores saved.' : j.error); setBusy(''); load(); }
  async function complete() { setBusy('done'); const r = await fetch(`/api/hl/${id}/complete`, { method: 'POST' }); const j = await r.json(); if (r.ok) router.push(`/human/${id}/report`); else { setMsg(j.error); setBusy(''); } }
  const aiOf = (q: any, k: string) => d.ai.find((a: any) => a.session_question_id === q.id && a.category_key === k && a.decision === 'pending');

  return (
    <div className="space-y-8">
      <div><h1 className="text-3xl font-semibold text-navy">Review and score</h1><Wave className="mt-2" />
        <p className="mt-3 max-w-3xl text-sm text-muted-foreground">Listen, correct the transcript and speakers, then enter the scores yourself. Nothing here becomes a final score until you save it. Tier 1 judges the technical content only, not nerves, accent or speed.</p></div>
      {msg && <p role="status" className="rounded-lg border bg-white p-3 text-sm">{msg}</p>}

      {role === 'owner' && <div className="rounded-xl border bg-white p-4 text-sm"><label className="flex items-start gap-2"><input type="checkbox" className="mt-1" disabled={locked} checked={d.h.ai_enabled} onChange={async e => { await fetch(`/api/hl/${id}/ai`, { method: 'POST', headers: J, body: JSON.stringify({ action: 'enable', on: e.target.checked }) }); load(); }} /><span><b>Allow AI to suggest scores (off by default).</b> If on, you will be shown the exact anonymised transcript text before anything is sent to Google. Audio is never sent.</span></label></div>}

      <section><h2 className="mb-2 font-serif text-xl text-navy">Full recording</h2>
        {d.fullParts.length ? d.fullParts.map((p: number) => <div key={p} className="mb-2"><p className="text-xs text-muted-foreground">Part {p + 1}</p><audio controls preload="none" className="w-full" src={`/api/hl/${id}/audio?segment=full&part=${p}`} /></div>) : <p className="text-sm text-muted-foreground">No full recording saved (it may have passed its retention period).</p>}
        <p className="mt-1 text-xs text-muted-foreground">Browsers cannot always jump within a recording made live, so use the per-answer clips below to jump straight to an answer.</p></section>

      {d.qs.map((q: any) => { const segs = d.segs.filter((s: any) => s.session_question_id === q.id); const ticked: string[] = q.checklist; const mean = t1.every((c: any) => sc[q.ord]?.scores?.[c.key]) ? t1.reduce((a: number, c: any) => a + sc[q.ord].scores[c.key], 0) / t1.length : null; return (
        <section key={q.id} className="rounded-xl border bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-brass">Question {q.ord} · {q.topic_code} {q.topic_title}</p>
          <h3 className="mt-1 text-lg font-semibold text-navy">{q.question_text}</h3>
          <details className="mt-2 rounded border p-2 text-sm"><summary className="cursor-pointer font-medium">Reference pack used (version {q.pack_id})</summary>
            <p className="mt-2"><b>Model answer:</b> {q.pack_snapshot.model_answer.map((x: any) => x.text).join(' ')}</p>
            <p className="mt-1"><b>Essential points</b> (✓ = ticked by you during the viva):</p><ul className="ml-4 list-disc">{q.pack_snapshot.essential_points.map((p: any) => <li key={p.id}>{ticked.includes(p.id) ? '✓' : '✗'} {p.text}</li>)}</ul></details>
          <div className="mt-3 space-y-2">{segs.map((s: any) => <Segment key={s.id} id={id} s={s} locked={locked} reload={load} />)}</div>
          {d.fus.filter((f: any) => f.session_question_id === q.id).length > 0 && <p className="mt-2 text-xs text-muted-foreground">Follow-ups asked: {d.fus.filter((f: any) => f.session_question_id === q.id).map((f: any) => `${f.text} (${f.source})`).join(' · ')}</p>}
          <div className="mt-4 rounded-lg bg-muted/40 p-3">
            <h4 className="font-serif text-lg text-navy">Your scores for this question</h4>
            <div className="mt-2 grid gap-3 md:grid-cols-3">{t1.map((c: any) => { const a = aiOf(q, c.key); const mine = sc[q.ord]?.scores?.[c.key]; return (
              <div key={c.key}><p className="text-sm font-medium text-navy">{c.name}</p>
                <Scale v={mine} on={n => !locked && setSc(p => ({ ...p, [q.ord]: { ...p[q.ord], scores: { ...p[q.ord]?.scores, [c.key]: n } } }))} />
                {a && <div className="mt-2 rounded border border-brass/40 bg-[#fffaf0] p-2 text-xs"><p><b>AI suggestion (not final): {a.score}</b> · {a.reference_point}</p>{a.quote && <p className="italic">“{a.quote}”</p>}<p className="text-muted-foreground">{a.rationale}</p>
                  <Button size="sm" variant="outline" className="mt-1" onClick={() => setSc(p => ({ ...p, [q.ord]: { ...p[q.ord], scores: { ...p[q.ord]?.scores, [c.key]: a.score } } }))}>Use {a.score}</Button>
                  {mine && mine !== a.score && <input placeholder="Why you differ (optional)" value={sc[q.ord]?.reasons?.[c.key] ?? ''} onChange={e => setSc(p => ({ ...p, [q.ord]: { ...p[q.ord], reasons: { ...p[q.ord]?.reasons, [c.key]: e.target.value } } }))} className="mt-1 w-full rounded border px-2 py-1" />}</div>}</div>); })}</div>
            <textarea value={sc[q.ord]?.comment ?? ''} onChange={e => setSc(p => ({ ...p, [q.ord]: { ...p[q.ord], comment: e.target.value } }))} rows={2} placeholder="Your comment on this answer…" className="mt-3 w-full rounded border p-2 text-sm" />
            <div className="mt-2 flex flex-wrap items-center gap-3"><Button className="bg-navy" disabled={locked || busy === 'q' + q.ord} onClick={() => saveQ(q)}>Save scores</Button><span className="text-sm">Technical average: <b>{mean == null ? '–' : mean.toFixed(2)}</b></span>
              {d.h.ai_enabled && !locked && <AiBox id={id} ord={q.ord} label="Ask AI to suggest scores" onDone={load} />}</div>
          </div></section>); })}

      <section className="rounded-xl border bg-white p-5"><h2 className="font-serif text-xl text-navy">How the candidate came across (whole viva)</h2>
        <p className="text-sm text-muted-foreground">Scored by you, once for the whole session.</p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">{t2c_.map((c: any) => { const a = d.ai.find((x: any) => x.session_question_id == null && x.category_key === c.key && x.decision === 'pending'); return (
          <div key={c.key}><p className="text-sm font-medium text-navy">{c.name}</p><p className="text-xs text-muted-foreground">{c.descriptor}</p><div className="mt-1"><Scale v={t2[c.key]} on={n => !locked && setT2(p => ({ ...p, [c.key]: n }))} /></div>
            {a && <p className="mt-1 text-xs text-[#7a5a14]">AI estimate, unconfirmed (not used anywhere until you enter a score): {a.score}{a.quote && ` · “${a.quote}”`}</p>}</div>); })}</div>
        <textarea value={t2c} onChange={e => setT2c(e.target.value)} rows={3} placeholder="Overall comments on the viva…" className="mt-3 w-full rounded border p-2 text-sm" />
        <div className="mt-2 flex flex-wrap items-center gap-3"><Button className="bg-navy" disabled={locked || busy === 't2'} onClick={saveT2}>Save overall scores</Button>{d.h.ai_enabled && !locked && <AiBox id={id} ord={null} label="Ask AI for an estimate" onDone={load} />}</div></section>

      <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4 shadow-md"><p className="text-sm text-muted-foreground">Completing locks the scores, updates topic mastery and the dashboard, and builds the report. It happens once.</p>
        <Button size="lg" className="bg-navy" disabled={locked || busy === 'done'} onClick={complete}>{busy === 'done' ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}Complete the viva and make the report</Button></div>
    </div>
  );
}
