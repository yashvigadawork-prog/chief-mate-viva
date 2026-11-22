'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Loader2, Plus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/bits';
import { SETUP_STEPS, StepBar } from '@/components/viva-steps';
import { cn } from '@/lib/utils';
import { planRound, progressText, slotState } from '@/lib/setup-plan';
import { barText, cardInfo, splitByUse, tally, usedText } from '@/lib/guide-ui';

// Screen 3 of the set-up: getting the questions and their answer guides ready. ("Answer guide" is what the database and the API call a reference pack.)
type Q = { ord: number; question_id: number; text: string; topic_code: string; topic_title: string; is_repeat: boolean; kind: string; source_ref: string; pack_status: string | null; pack_insufficient: boolean | null; pack_id: number | null; approved_by?: string | null; pack_serious?: boolean | null; swap_count: number; mastery: string; used_count: number; last_used: string | null };
const api = (id: string, p: string, init?: RequestInit) => fetch(`/api/hl/${id}/${p}`, init).then(async r => ({ ok: r.ok, j: await r.json() }));
const post = (id: string, p: string, body: unknown, method = 'POST') => api(id, p, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const TONE = { good: 'bg-[#dcefe5] text-st-strong border-[#a9d3bd]', warn: 'bg-[#f6ecd6] text-st-improving border-[#e4d09b]', bad: 'bg-[#f6e3e3] text-st-weak border-[#e3b9b9]', idle: 'bg-[#e7edf4] text-st-none border-[#c9d5e2]' } as const;
const MARK = { good: '✓', warn: '!', bad: '✕', idle: '○' } as const; // a symbol as well as a colour, so the status never depends on colour alone
function Chip({ tone, children, busy }: { tone: keyof typeof TONE; children: React.ReactNode; busy?: boolean }) {
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium', TONE[tone])}>{busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <span aria-hidden className="font-bold">{MARK[tone]}</span>}{children}</span>;
}
const big = 'min-h-12 text-base';

function GuideReview({ id, qid, onDone }: { id: string; qid: number; onDone: () => void }) {
  const [d, setD] = useState<any>(null); const [rm, setRm] = useState<string[]>([]); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { api(id, `packs?questionId=${qid}`).then(r => setD(r.j.pack)); }, [id, qid]);
  if (!d) return <p className="p-3 text-base text-muted-foreground">Loading the answer guide…</p>;
  const src = Object.fromEntries((d.sources as any[]).map(s => [s.id, s]));
  const P = d.pack;
  const Tag = ({ s }: { s: string[] }) => <span className="ml-1">{s.map(x => <span key={x} className={cn('mr-1 rounded px-1.5 py-0.5 text-[11px] font-semibold', x.startsWith('W') ? 'bg-[#fff6e0] text-[#7a5a14]' : 'bg-accent text-navy')}>{x.startsWith('W') ? 'Web' : 'Study material'}</span>)}</span>;
  const List = ({ k, title }: { k: string; title: string }) => !P[k]?.length ? null : (
    <div className="mt-4"><h4 className="text-sm font-semibold text-navy">{title}</h4>
      <ul className="mt-1 space-y-2 text-base">{P[k].map((x: any, i: number) => { const key = `${k}:${i}`, off = rm.includes(key); return (
        <li key={i} className={cn('flex flex-col gap-1 rounded-lg bg-muted/40 p-3 sm:flex-row sm:items-start sm:gap-3', off && 'opacity-40 line-through')}>
          <span className="flex-1">{x.text}{x.src && <Tag s={x.src} />}{P.checks && x.quote_ok === false && <span className="ml-1 text-sm font-semibold text-destructive">⚠ not found in its source</span>}{x.targets && <span className="ml-1 text-sm text-muted-foreground">(tests {x.targets.join(', ')})</span>}</span>
          <label className="flex min-h-11 shrink-0 items-center gap-2 self-start text-sm text-muted-foreground"><input type="checkbox" className="size-5" checked={off} onChange={() => setRm(off ? rm.filter(z => z !== key) : [...rm, key])} />Remove</label></li>); })}</ul></div>);
  async function decide(decision: string) {
    setBusy(true); setErr(''); const r = await post(id, 'packs', { packId: d.id, decision, removeItems: rm }, 'PUT');
    if (!r.ok) { setErr(r.j.error); setBusy(false); return; } onDone();
  }
  return (
    <div className="mt-3 rounded-xl border-2 border-deep/30 bg-white p-3 sm:p-4">
      {P.checks && (P.checks.ok
        ? <p role="status" className="rounded-lg bg-[#dcefe5] p-3 text-base text-st-strong">All the automatic checks passed. Every line was found word for word in its source, no figure is missing from its source, and nothing relies only on the web.</p>
        : <div role="status" className="rounded-lg bg-[#f6ecd6] p-3 text-base text-st-improving"><p className="font-semibold">Please look at {P.checks.reasons.length === 1 ? 'this' : 'these'} before you approve:</p><ul className="ml-5 mt-1 list-disc">{P.checks.reasons.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul></div>)}
      {P.insufficient && <p className="mt-3 rounded-lg bg-[#f6e3e3] p-3 text-base text-st-weak">Your study material has too little on this to build a trustworthy answer guide, so it cannot be approved. Choose &ldquo;Don&rsquo;t use this&rdquo; and swap the question.</p>}
      <p className="mt-3 text-sm text-muted-foreground">Read it. If a line looks wrong, tick Remove next to it. This guide is for the examiner only; the candidate never sees it.</p>
      <List k="model_answer" title="What a good answer says" /><List k="essential_points" title="Points the candidate should make" /><List k="regulations" title="Rules and codes" /><List k="technical_details" title="Technical details" /><List k="common_mistakes" title="Common mistakes" /><List k="follow_ups" title="Follow-up questions you can ask" />
      {P.marking_guidance && <div className="mt-4 text-base"><h4 className="text-sm font-semibold text-navy">How to mark</h4>{Object.entries(P.marking_guidance).map(([k, v]) => <p key={k}><b className="capitalize">{k}:</b> {String(v)}</p>)}</div>}
      <details className="mt-4 text-sm"><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-deep">Where each line comes from</summary>
        <ul className="space-y-2">{Object.values(src).map((s: any) => <li key={s.id} className="rounded-lg bg-muted/40 p-3"><b>{s.id.startsWith('W') ? 'Web' : 'Your study material'}:</b> {s.label}<p className="mt-1 text-muted-foreground">{(s.text ?? '').slice(0, 400)}</p></li>)}</ul></details>
      {err && <p role="alert" className="mt-3 text-base text-destructive">{err}</p>}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">{d.status === 'approved'
        ? <><p className="self-center text-base text-st-strong sm:flex-1">{d.approved_by === 'auto' ? 'Approved automatically because every check passed.' : d.approved_by === 'auto_minor' ? 'Approved automatically. It leans partly on web pages rather than your study material.' : 'You approved this answer guide.'}</p><Button variant="outline" className={cn(big, 'sm:px-6')} disabled={busy} onClick={() => decide('reject')}><X className="mr-2 size-4" aria-hidden />Don&rsquo;t use this</Button></>
        : <><Button className={cn(big, 'bg-st-strong text-white hover:bg-st-strong/90 sm:px-6')} disabled={busy || P.insufficient} onClick={() => decide('approve')}><Check className="mr-2 size-4" aria-hidden />Looks good, use it</Button>
          <Button variant="outline" className={cn(big, 'sm:px-6')} disabled={busy} onClick={() => decide('reject')}><X className="mr-2 size-4" aria-hidden />Don&rsquo;t use this</Button></>}</div>
    </div>
  );
}

export function HumanPrepare({ id, role, arrangement }: { id: string; role: 'owner' | 'guest'; arrangement: string }) {
  const router = useRouter(); const owner = role === 'owner';
  const [qs, setQs] = useState<Q[]>([]); const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const [swapMsg, setSwapMsg] = useState('');
  const [note, setNote] = useState(''); const [prog, setProg] = useState(''); const stop = useRef(false); const sawWait = useRef(false); const waitedMs = useRef(0);
  const [open, setOpen] = useState<number | null>(null); const [picker, setPicker] = useState<{ mode: 'add' | 'replace'; ord?: number } | null>(null);
  const [tab, setTab] = useState<'ready' | 'search'>('ready'); const pickerBox = useRef<HTMLDivElement>(null);
  const [term, setTerm] = useState(''); const [res, setRes] = useState<any[]>([]);
  const [inv, setInv] = useState<{ path: string; pin: string } | null>(null); const [invSt, setInvSt] = useState<any>(null);
  const load = useCallback(async () => { const r = await api(id, 'plan'); if (r.ok) setQs(r.j.questions); }, [id]);
  useEffect(() => { load(); if (owner) api(id, 'invite').then(r => setInvSt(r.j.invite)); }, [id, owner, load]);
  useEffect(() => { if (!picker) return; const t = setTimeout(async () => { const r = await api(id, tab === 'ready' ? `plan?ready=1&term=${encodeURIComponent(term)}` : `plan?search=${encodeURIComponent(term)}`); setRes(r.j.results ?? []); }, 250); return () => clearTimeout(t); }, [term, picker, id, tab]);
  useEffect(() => { if (picker) pickerBox.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [picker]);

  const act = async (b: any) => {
    setBusy(b.action); setErr(''); if (b.action === 'swap') setSwapMsg('');
    const r = await post(id, 'plan', b);
    if (r.ok) { setQs(r.j.questions); if (r.j.swap?.ok) setSwapMsg(`Swapped "${r.j.swap.from.text.slice(0, 60)}" for "${r.j.swap.to.text.slice(0, 60)}". ${r.j.swap.to.state === 'approved' ? 'It already has an approved answer guide.' : r.j.swap.to.state === 'draft' ? 'It already has an answer guide waiting for your check.' : 'It still needs an answer guide: tap Get answer guide.'}`); }
    else setErr(r.j.error);
    setBusy('');
  };
  // Waits in one-second steps so "Stop" works straight away.
  const nap = async (ms: number) => { for (const end = Date.now() + ms; Date.now() < end && !stop.current;) await new Promise(r => setTimeout(r, 1000)); };
  // Drafts one pack. Google being busy is not a failure: wait until the time the server gives, then ask again. Returns null when drafted, or the reason it could not be.
  async function draftOne(qid: number): Promise<string | null> {
    let lost = 0;
    while (!stop.current) {
      let r: { ok: boolean; j: any } | null = null;
      try { r = await post(id, 'packs', { questionId: qid }); } catch { r = null; } // a dropped connection, or the platform cutting the request off in plain text
      if (!r) { if (++lost > 6) return 'Could not reach the server. Check your connection and try again.'; setNote('Lost the connection to the server. Trying again in 10 seconds…'); await nap(10_000); continue; }
      lost = 0;
      if (r.j.already) { setNote('This answer guide is already being made. Checking again shortly…'); await nap(8000); setNote(''); return null; } // another tap or tab is drafting it: never start a second draft
      if (r.j.wait) {
        sawWait.current = true; const wait = r.j.retryAt - Date.now();
        if (wait > 20 * 60_000) return r.j.message;
        const nap1 = Math.min(Math.max(wait, 5000), 10 * 60_000); waitedMs.current += nap1; // a run never waits for Google more than 30 minutes in total
        if (waitedMs.current > 30 * 60_000) return 'Google has been busy for about 30 minutes. Whatever is already prepared is kept. Try again later.';
        setNote(`${r.j.message} Waiting, then trying again. Keep this page open.`); await nap(nap1); continue;
      }
      setNote(''); return r.ok ? null : (r.j.error ?? 'Could not make this answer guide.');
    }
    return 'Stopped.';
  }
  async function draft(qid: number) { stop.current = false; waitedMs.current = 0; setBusy('draft' + qid); setErr(''); const e = await draftOne(qid); if (e && !stop.current) setErr(e); setNote(''); await load(); setBusy(''); }
  // One pack at a time: Google's pause is shared, so several at once would only be refused together.
  async function draftAll() {
    const todo = qs.filter(x => x.pack_status !== 'approved' && x.pack_status !== 'draft'); stop.current = false; waitedMs.current = 0; setBusy('draftall'); setErr('');
    const failed: string[] = [];
    for (const [i, x] of todo.entries()) {
      if (stop.current) break;
      setProg(`Making answer guide ${i + 1} of ${todo.length}`); const e = await draftOne(x.question_id); if (e && !stop.current) failed.push(e); await load();
    }
    setProg(''); setNote(''); if (failed.length) setErr(`${failed.length} of ${todo.length} answer guides could not be made. ${failed[0]}`); setBusy('');
  }
  // "Get my viva ready": pick the questions, then run rounds until every slot is ready or stuck. Swaps first (instant), then up to 2 drafts at once (1 after Google has said it is busy).
  // Each question is tried a bounded number of times (the planner and the swap caps), so this always ends.
  async function makeViva() {
    // It picks a fresh set of questions, so never do that silently over a list that already has ready packs (the packs stay saved either way).
    if (qs.some(x => slotState(x, new Set()) === 'ready') && !window.confirm('This chooses a new set of questions and replaces the list below. Answer guides you already have stay saved. Continue?')) return;
    stop.current = false; sawWait.current = false; waitedMs.current = 0; setBusy('makeviva'); setErr(''); setSwapMsg(''); setProg('Choosing questions…');
    const gaveUp = new Set<number>(), swaps: string[] = []; let width = 2, slots: Q[] = [], last = planRound([], { width, gaveUp });
    try {
      const r = await post(id, 'plan', { action: 'auto_setup' }); if (!r.ok) { setErr(r.j.error); return; }
      slots = r.j.questions; setQs(slots);
      for (let guard = 0; guard < 40 && !stop.current; guard++) {
        last = planRound(slots, { width, gaveUp }); setProg(progressText(slots, gaveUp)); if (last.done) break;
        for (const ord of last.swap) {
          const sw = await post(id, 'plan', { action: 'swap', ord });
          if (sw.ok && sw.j.swap?.ok) { slots = sw.j.questions; setQs(slots); swaps.push(`"${sw.j.swap.from.text.slice(0, 50)}" for "${sw.j.swap.to.text.slice(0, 50)}"`); }
          else { const sl = slots.find(x => x.ord === ord); if (sl) gaveUp.add(sl.question_id); }
        }
        const drafts = last.draft.map(ord => slots.find(x => x.ord === ord)).filter((x): x is Q => !!x);
        const results = await Promise.all(drafts.map(x => draftOne(x.question_id)));
        results.forEach((e, i) => { if (e && !stop.current) gaveUp.add(drafts[i].question_id); }); // could not be drafted at all: never retried in this run
        if (sawWait.current) width = 1;
        const l = await api(id, 'plan'); if (l.ok) { slots = l.j.questions; setQs(slots); }
      }
      const ready = slots.filter(x => slotState(x, gaveUp) === 'ready'), review = ready.filter(x => x.pack_status === 'draft').length;
      setProg(`${ready.length} of ${slots.length} questions ready`);
      if (swaps.length) setSwapMsg(`Swapped ${swaps.length}: ${swaps.join('; ')}.`);
      const stuck = planRound(slots, { width, gaveUp }).stuck;
      if (stop.current) setErr(`Stopped. ${ready.length} of ${slots.length} questions are ready.`);
      else if (stuck.length) setErr(`${stuck.length} question${stuck.length > 1 ? 's' : ''} could not be prepared (questions ${stuck.map(x => x.ord).join(', ')}). ${stuck[0].why}`);
      else if (review) setSwapMsg(m => `${m ? m + ' ' : ''}All ${slots.length} questions have answer guides. ${review} ${review > 1 ? 'need' : 'needs'} your check.`);
      else setSwapMsg(m => `${m ? m + ' ' : ''}All ${slots.length} questions are ready.`);
    } finally { setNote(''); await load(); setBusy(''); setTimeout(() => setProg(''), 4000); }
  }
  async function start() { setBusy('start'); const r = await post(id, 'start', {}); if (!r.ok) { setErr(r.j.error); setBusy(''); return; } router.push(`/human/${id}/examiner`); }
  const makeInvite = async () => { const r = await post(id, 'invite', {}); if (r.ok) { setInv(r.j); setInvSt({ status: 'active', failed_attempts: 0 }); } };
  // Opened straight after "Build my viva" (?go=1): get everything ready without another tap. The address is cleaned so a refresh does not start it again.
  const auto = useRef(false);
  useEffect(() => { if (auto.current || !owner || new URLSearchParams(location.search).get('go') !== '1') return; auto.current = true; history.replaceState(null, '', location.pathname); makeViva(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const copy = (t: string) => navigator.clipboard?.writeText(t);

  const t = tally(qs), working = busy === 'makeviva' || busy === 'draftall' || busy.startsWith('draft');
  const closeMenu = (e: React.MouseEvent) => (e.currentTarget as HTMLElement).closest('details')?.removeAttribute('open');
  const pickRow = async (r: any) => { await act(picker!.mode === 'add' ? { action: 'add', questionId: r.id } : { action: 'replace', ord: picker!.ord, questionId: r.id }); setPicker(null); };
  const Row = ({ r }: { r: any }) => { const info = cardInfo(r); return (
    <li><button disabled={r.in_viva || !!busy} onClick={() => pickRow(r)} className="flex min-h-14 w-full flex-col items-start gap-2 rounded-lg border bg-white p-3 text-left hover:bg-accent/60 disabled:opacity-60 sm:flex-row sm:justify-between">
      <span className="text-base"><span className="font-semibold text-navy">{r.topic_code}</span> {r.text.slice(0, 160)}<span className="mt-1 block text-sm text-muted-foreground">{usedText(r.used_count, r.last_used)}</span></span>
      <Chip tone={r.in_viva ? 'idle' : info.tone}>{r.in_viva ? 'Already in this viva' : info.label}</Chip></button></li>); };
  const split = splitByUse(res);

  return (
    <div className="space-y-5 pb-40">
      <div><StepBar step={3} labels={SETUP_STEPS} />
        <h1 className="mt-3 text-3xl font-semibold text-navy">Getting your questions ready</h1>
        <p className="mt-2 max-w-3xl text-base text-muted-foreground">Each question needs an <b>answer guide</b>: a private cheat sheet for the examiner. Guides that pass every automatic check are approved for you. Anything unsure waits for your check.</p>
        <p className="mt-2"><span className="rounded-full border bg-white px-3 py-1 text-sm text-muted-foreground">{arrangement === 'one' ? 'One device' : arrangement === 'two' ? 'Two devices, same room' : 'Remote'}</span></p></div>

      <section aria-live="polite" className="rounded-2xl border-2 bg-white p-5 shadow-sm">
        <p className="font-serif text-3xl text-navy"><span className="tnum">{t.ready}</span> of <span className="tnum">{t.total}</span> ready</p>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-border" role="progressbar" aria-valuemin={0} aria-valuemax={t.total} aria-valuenow={t.ready} aria-label="Questions ready"><div className="h-full rounded-full bg-st-strong transition-all" style={{ width: `${t.total ? (t.ready / t.total) * 100 : 0}%` }} /></div>
        {working && <p className="mt-3 text-base font-medium text-navy">Working on it. Please keep this page open.</p>}
        {(prog || note) && <p role="status" className="mt-2 text-base text-muted-foreground">{prog}{prog && note ? ' · ' : ''}{note}</p>}
        {swapMsg && <p role="status" className="mt-2 text-base text-muted-foreground">{swapMsg}</p>}
        {err && <p role="alert" className="mt-2 rounded-lg bg-[#f6e3e3] p-3 text-base text-destructive">{err}</p>}
        {t.check > 0 && !working && <p className="mt-3 rounded-lg bg-[#f6ecd6] p-3 text-base text-st-improving"><b>{t.check} answer guide{t.check > 1 ? 's need' : ' needs'} your check.</b> Tap &ldquo;Check it&rdquo; on {t.check > 1 ? 'each one' : 'it'}.</p>}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          {working && <Button variant="outline" className={cn(big, 'sm:px-8')} onClick={() => { stop.current = true; }}>Stop</Button>}
          {owner && !working && !t.allReady && <Button className={cn('h-14 bg-navy text-base hover:bg-deep sm:px-8')} disabled={!!busy} onClick={makeViva}>{t.ready || t.check || t.failed ? 'Try again to get my viva ready' : 'Get my viva ready'}</Button>}
        </div>
        {owner && <details className="mt-3 text-base"><summary className="flex min-h-11 cursor-pointer items-center text-deep underline">More options</summary>
          <div className="flex flex-col gap-2 pt-1 sm:flex-row">
            <Button variant="outline" className={big} disabled={!!busy} onClick={() => { if (!qs.some(x => slotState(x, new Set()) === 'ready') || window.confirm('This picks a different set of questions and replaces the list below. Continue?')) act({ action: 'regenerate' }); }}>Pick a different set of questions</Button>
            <Button variant="outline" className={big} disabled={!!busy} onClick={draftAll}>Make answer guides for questions without one</Button></div></details>}
      </section>

      <ol className="space-y-3">
        {qs.map(x => { const info = cardInfo(x), waiting = info.state === 'none' && (busy === 'makeviva' || busy === 'draftall'), making = busy === 'draft' + x.question_id; return (
          <li key={x.ord} className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="text-sm font-medium text-brass">Question {x.ord} of {qs.length} · {x.topic_code} {x.topic_title.slice(0, 50)}</p>
            <p className="mt-1 text-xl font-medium leading-snug text-navy">{x.text}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Chip tone={making || waiting ? 'idle' : info.tone} busy={making || waiting}>{making ? 'Getting ready…' : waiting ? 'Waiting its turn…' : info.label}</Chip>
              <span className={cn('rounded-full border px-3 py-1 text-sm', x.used_count ? 'border-border text-muted-foreground' : 'border-deep/30 bg-accent/50 text-deep')}>{usedText(x.used_count, x.last_used)}</span>
              {x.is_repeat && <span className="rounded-full border border-border px-3 py-1 text-sm text-muted-foreground">Repeat</span>}
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">Topic strength: <StatusBadge status={x.mastery} /></p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              {owner && info.action === 'check' && <Button className={cn(big, 'bg-navy hover:bg-deep sm:px-8')} onClick={() => setOpen(open === x.ord ? null : x.ord)}>{open === x.ord ? 'Hide it' : 'Check it'}</Button>}
              {owner && info.action === 'swap' && <Button className={cn(big, 'bg-navy hover:bg-deep sm:px-8')} disabled={!!busy} onClick={() => act({ action: 'swap', ord: x.ord })}>{busy === 'swap' ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> : null}Swap for another question</Button>}
              {owner && info.action === 'make' && <Button className={cn(big, 'bg-navy hover:bg-deep sm:px-8')} disabled={!!busy} onClick={() => draft(x.question_id)}>{making ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> : null}Get answer guide</Button>}
              {!owner && info.action !== 'none' && <p className="text-base text-muted-foreground">The owner will get this one ready.</p>}
              <details className="relative sm:ml-auto"><summary className={cn(big, 'flex cursor-pointer list-none items-center justify-center rounded-lg border px-5 font-medium')}>More</summary>
                <div className="z-10 mt-2 flex flex-col gap-1 rounded-xl border bg-white p-2 shadow-md sm:absolute sm:right-0 sm:w-72">
                  {x.ord > 1 && <Button variant="ghost" className={cn(big, 'justify-start')} disabled={!!busy} onClick={e => { closeMenu(e); act({ action: 'move', ord: x.ord, dir: 'up' }); }}>Move up</Button>}
                  {x.ord < qs.length && <Button variant="ghost" className={cn(big, 'justify-start')} disabled={!!busy} onClick={e => { closeMenu(e); act({ action: 'move', ord: x.ord, dir: 'down' }); }}>Move down</Button>}
                  <Button variant="ghost" className={cn(big, 'justify-start')} onClick={e => { closeMenu(e); setPicker({ mode: 'replace', ord: x.ord }); setTab('ready'); setTerm(x.topic_code); }}>Choose a different question</Button>
                  {owner && (x.pack_status === 'approved' || x.pack_status === 'draft') && <Button variant="ghost" className={cn(big, 'justify-start')} onClick={e => { closeMenu(e); setOpen(open === x.ord ? null : x.ord); }}>{open === x.ord ? 'Hide the answer guide' : 'Read the answer guide'}</Button>}
                  {owner && x.pack_status === 'approved' && <Button variant="ghost" className={cn(big, 'justify-start')} disabled={!!busy} onClick={e => { closeMenu(e); draft(x.question_id); }}>Make a new answer guide</Button>}
                  <Button variant="ghost" className={cn(big, 'justify-start text-destructive')} onClick={e => { closeMenu(e); if (window.confirm('Remove this question from the viva?')) act({ action: 'remove', ord: x.ord }); }}>Remove this question</Button>
                </div></details>
            </div>
            {open === x.ord && owner && (x.pack_status === 'draft' || x.pack_status === 'approved') && <GuideReview id={id} qid={x.question_id} onDone={() => { setOpen(null); load(); }} />}
          </li>); })}
      </ol>

      {!picker && <Button variant="outline" className={cn(big, 'h-14 w-full sm:w-auto sm:px-8')} onClick={() => { setPicker({ mode: 'add' }); setTab('ready'); setTerm(''); }}><Plus className="mr-2 size-5" aria-hidden />Add a question</Button>}
      {picker && <div ref={pickerBox} className="rounded-2xl border-2 border-deep/30 bg-white p-4">
        <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold text-navy">{picker.mode === 'add' ? 'Add a question' : `Choose a different question for question ${picker.ord}`}</h2><Button variant="outline" className={big} onClick={() => setPicker(null)}>Close</Button></div>
        <div role="tablist" className="mt-3 grid grid-cols-2 gap-2">{([['ready', 'Ready to use'], ['search', 'Search all questions']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('min-h-12 rounded-lg border-2 text-base font-medium', tab === k ? 'border-deep bg-accent/50 text-navy' : 'border-border')}>{l}</button>)}</div>
        <div className="mt-3 flex items-center gap-2 rounded-lg border px-3"><Search className="size-5 text-muted-foreground" aria-hidden /><input value={term} onChange={e => setTerm(e.target.value)} placeholder={tab === 'ready' ? 'Search by word or topic' : 'Search by word or topic'} aria-label="Search" className="h-12 flex-1 bg-transparent text-base outline-none" /></div>
        {tab === 'ready'
          ? <div className="mt-3 space-y-3"><p className="text-sm text-muted-foreground">These already have an answer guide, so nothing to wait for. Not used yet comes first.</p>
              <ul className="space-y-2">{split.fresh.map(r => <Row key={r.id} r={r} />)}</ul>
              {!split.fresh.length && <p className="rounded-lg bg-muted/50 p-3 text-base text-muted-foreground">Nothing new and ready right now. Try the search tab to pick any question; its answer guide is made in about a minute.</p>}
              {split.used.length > 0 && <details className="rounded-xl border"><summary className="flex min-h-12 cursor-pointer items-center px-3 text-base font-semibold text-navy">Already used ({split.used.length})</summary><ul className="space-y-2 border-t p-2">{split.used.map(r => <Row key={r.id} r={r} />)}</ul></details>}</div>
          : <ul className="mt-3 max-h-96 space-y-2 overflow-y-auto">{res.map(r => <Row key={r.id} r={r} />)}{!res.length && <li className="p-2 text-base text-muted-foreground">No questions found. Try a different word.</li>}</ul>}
      </div>}

      {owner && <details className="rounded-2xl border bg-white"><summary className="flex min-h-14 cursor-pointer items-center px-4 text-base font-semibold text-navy">Invite a guest examiner (optional)</summary>
        <div className="border-t p-4"><p className="text-base text-muted-foreground">One link for this viva only. It expires in 24 hours and works on the first browser that uses it. Send the 6-digit PIN by a different route. The guest sees only this viva.</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row"><Button variant="outline" className={big} onClick={makeInvite}>Create invitation</Button>
          {invSt && invSt.status !== 'revoked' && <Button variant="outline" className={big} onClick={async () => { await post(id, 'invite', { action: 'revoke' }); setInv(null); setInvSt({ status: 'revoked' }); }}>Revoke</Button>}</div>
        {inv && <div className="mt-3 space-y-2 rounded-lg bg-accent/50 p-3 text-base"><p className="flex items-center gap-2 break-all"><b>Link:</b> {location.origin}{inv.path}<Button size="icon" variant="ghost" aria-label="Copy link" onClick={() => copy(location.origin + inv.path)}><Copy className="size-4" /></Button></p>
          <p className="flex items-center gap-2"><b>PIN:</b> <span className="tnum text-2xl tracking-[0.3em]">{inv.pin}</span><Button size="icon" variant="ghost" aria-label="Copy PIN" onClick={() => copy(inv.pin)}><Copy className="size-4" /></Button></p><p className="text-sm text-muted-foreground">The PIN is shown only now and cannot be looked up later.</p></div>}
        {invSt && !inv && <p className="mt-2 text-base text-muted-foreground">Latest invitation: {invSt.status}{invSt.failed_attempts ? `, ${invSt.failed_attempts} wrong PIN attempt(s)` : ''}.</p>}</div></details>}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-white/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(11,37,69,0.08)] backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-base font-medium text-navy">{barText(t)}</p>{t.allReady && <p className="text-sm text-muted-foreground">The questions are locked when you continue.</p>}</div>
          <Button size="lg" className="h-14 bg-navy text-base hover:bg-deep sm:px-10" disabled={!t.allReady || !!busy} onClick={start}>{busy === 'start' ? <Loader2 className="mr-2 size-5 animate-spin" aria-hidden /> : null}Continue</Button></div></div>
    </div>
  );
}
