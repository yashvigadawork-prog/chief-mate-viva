'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Check, Copy, Loader2, Plus, RefreshCw, Search, ShieldCheck, Trash2, X, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/bits';
import { Wave } from '@/components/maritime';
import { cn } from '@/lib/utils';
import { planRound, progressText, slotState } from '@/lib/setup-plan';

type Q = { ord: number; question_id: number; text: string; topic_code: string; topic_title: string; is_repeat: boolean; kind: string; source_ref: string; pack_status: string | null; pack_insufficient: boolean | null; pack_id: number | null; approved_by?: string | null; swap_count: number; mastery: string };
const api = (id: string, p: string, init?: RequestInit) => fetch(`/api/hl/${id}/${p}`, init).then(async r => ({ ok: r.ok, j: await r.json() }));
const post = (id: string, p: string, body: unknown, method = 'POST') => api(id, p, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

function PackBadge({ s, by }: { s: string | null; by?: string | null }) {
  const m: Record<string, [string, string]> = { approved: [by === 'auto' ? 'Auto-approved: all checks passed' : 'Pack approved', 'bg-[#dcefe5] text-st-strong border-[#a9d3bd]'], draft: ['Draft: needs your review', 'bg-[#f6ecd6] text-st-improving border-[#e4d09b]'], rejected: ['Rejected: draft again', 'bg-[#f6e3e3] text-st-weak border-[#e3b9b9]'] };
  const [t, c] = m[s ?? ''] ?? ['No pack yet', 'bg-[#e7edf4] text-st-none border-[#c9d5e2]'];
  return <span className={cn('inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium', c)}>{t}</span>;
}

function PackReview({ id, qid, onDone }: { id: string; qid: number; onDone: () => void }) {
  const [d, setD] = useState<any>(null); const [rm, setRm] = useState<string[]>([]); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { api(id, `packs?questionId=${qid}`).then(r => setD(r.j.pack)); }, [id, qid]);
  if (!d) return <p className="p-3 text-sm text-muted-foreground">Loading…</p>;
  const src = Object.fromEntries((d.sources as any[]).map(s => [s.id, s]));
  const P = d.pack;
  const Chips = ({ s }: { s: string[] }) => <span className="ml-1">{s.map(x => <span key={x} title={src[x]?.label + ': ' + (src[x]?.text ?? '').slice(0, 300)} className={cn('mr-1 cursor-help rounded px-1 text-[10px] font-semibold', x.startsWith('W') ? 'bg-[#fff6e0] text-[#7a5a14]' : 'bg-accent text-navy')}>{x}</span>)}</span>;
  const List = ({ k, title }: { k: string; title: string }) => !P[k]?.length ? null : (
    <div className="mt-3"><h4 className="text-xs font-semibold uppercase tracking-wider text-brass">{title}</h4>
      <ul className="mt-1 space-y-1 text-sm">{P[k].map((x: any, i: number) => { const key = `${k}:${i}`, off = rm.includes(key); return (
        <li key={i} className={cn('flex items-start gap-2', off && 'opacity-40 line-through')}>
          <input type="checkbox" aria-label="Remove this item" className="mt-1" checked={off} onChange={() => setRm(off ? rm.filter(z => z !== key) : [...rm, key])} />
          <span title={x.quote ? `Quote from the source: “${x.quote}”` : undefined}>{x.text}{x.src && <Chips s={x.src} />}{P.checks && x.quote_ok === false && <span className="ml-1 text-xs font-semibold text-destructive" title="This item's quote was not found word for word in the source it cites">⚠ check</span>}{x.targets && <span className="ml-1 text-xs text-muted-foreground">(tests {x.targets.join(', ')})</span>}</span></li>); })}</ul></div>);
  async function decide(decision: string) {
    setBusy(true); setErr(''); const r = await post(id, 'packs', { packId: d.id, decision, removeItems: rm }, 'PUT');
    if (!r.ok) { setErr(r.j.error); setBusy(false); return; } onDone();
  }
  return (
    <div className="mt-3 rounded-lg border bg-white p-4">
      <p className="text-xs text-muted-foreground">Check each point against its source (hover a source tag). Tick anything wrong to remove it. Blue tags = your study material, amber = web.</p>
      {P.checks && (P.checks.ok
        ? <p role="status" className="mt-2 rounded bg-[#dcefe5] p-2 text-sm text-st-strong">Automatic checks passed: all {P.checks.items} items have a quote that appears word for word in their source, no figure is missing from its source, and no item relies only on the web.</p>
        : <div role="status" className="mt-2 rounded bg-[#f6ecd6] p-2 text-sm text-st-improving"><p className="font-medium">Automatic checks found {P.checks.reasons.length} thing{P.checks.reasons.length > 1 ? 's' : ''} to look at:</p><ul className="ml-4 list-disc">{P.checks.reasons.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul></div>)}
      {P.insufficient && <p className="mt-2 rounded bg-[#f6e3e3] p-2 text-sm text-st-weak">The sources support too little to build a trustworthy pack. You cannot approve this draft; try drafting again or replace the question.</p>}
      <List k="model_answer" title="Model answer" /><List k="essential_points" title="Essential points" /><List k="regulations" title="Regulations and codes" /><List k="technical_details" title="Technical details" /><List k="common_mistakes" title="Common mistakes" /><List k="follow_ups" title="Prepared follow-ups" />
      {P.marking_guidance && <div className="mt-3 text-sm"><h4 className="text-xs font-semibold uppercase tracking-wider text-brass">Marking guidance</h4>{Object.entries(P.marking_guidance).map(([k, v]) => <p key={k}><b className="capitalize">{k}:</b> {String(v)}</p>)}</div>}
      {err && <p role="alert" className="mt-2 text-sm text-destructive">{err}</p>}
      <div className="mt-4 flex gap-2">{d.status === 'approved'
        ? <><span className="self-center text-sm text-st-strong">{d.approved_by === 'auto' ? 'Approved automatically because every check passed.' : 'You approved this pack.'}</span><Button size="sm" variant="outline" disabled={busy} onClick={() => decide('reject')}><X className="mr-1 size-4" />Un-approve (reject)</Button></>
        : <><Button size="sm" className="bg-st-strong" disabled={busy || P.insufficient} onClick={() => decide('approve')}><Check className="mr-1 size-4" />Approve this pack</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => decide('reject')}><X className="mr-1 size-4" />Reject</Button></>}</div>
    </div>
  );
}

export function HumanPrepare({ id, role, arrangement }: { id: string; role: 'owner' | 'guest'; arrangement: string }) {
  const router = useRouter(); const owner = role === 'owner';
  const [qs, setQs] = useState<Q[]>([]); const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const [swapMsg, setSwapMsg] = useState('');
  const [note, setNote] = useState(''); const [prog, setProg] = useState(''); const stop = useRef(false); const sawWait = useRef(false); const waitedMs = useRef(0);
  const [open, setOpen] = useState<number | null>(null); const [picker, setPicker] = useState<{ mode: 'add' | 'replace'; ord?: number } | null>(null);
  const [term, setTerm] = useState(''); const [res, setRes] = useState<any[]>([]);
  const [inv, setInv] = useState<{ path: string; pin: string } | null>(null); const [invSt, setInvSt] = useState<any>(null);
  const load = useCallback(async () => { const r = await api(id, 'plan'); if (r.ok) setQs(r.j.questions); }, [id]);
  useEffect(() => { load(); if (owner) api(id, 'invite').then(r => setInvSt(r.j.invite)); }, [id, owner, load]);
  useEffect(() => { if (!picker) return; const t = setTimeout(async () => { const r = await api(id, `plan?search=${encodeURIComponent(term)}`); setRes(r.j.results ?? []); }, 250); return () => clearTimeout(t); }, [term, picker, id]);

  const act = async (b: any) => {
    setBusy(b.action); setErr(''); if (b.action === 'swap') setSwapMsg('');
    const r = await post(id, 'plan', b);
    if (r.ok) { setQs(r.j.questions); if (r.j.swap?.ok) setSwapMsg(`Swapped "${r.j.swap.from.text.slice(0, 60)}" for "${r.j.swap.to.text.slice(0, 60)}". ${r.j.swap.to.state === 'approved' ? 'It already has an approved pack.' : r.j.swap.to.state === 'draft' ? 'It already has a draft pack to review.' : 'Press Draft pack for it.'}`); }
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
      if (r.j.already) { setNote('This pack is already being drafted. Checking again shortly…'); await nap(8000); setNote(''); return null; } // another tap or tab is drafting it: never start a second draft
      if (r.j.wait) {
        sawWait.current = true; const wait = r.j.retryAt - Date.now();
        if (wait > 20 * 60_000) return r.j.message;
        const nap1 = Math.min(Math.max(wait, 5000), 10 * 60_000); waitedMs.current += nap1; // a run never waits for Google more than 30 minutes in total
        if (waitedMs.current > 30 * 60_000) return 'Google has been busy for about 30 minutes. Whatever is already prepared is kept. Try again later.';
        setNote(`${r.j.message} Waiting, then trying again. Keep this page open.`); await nap(nap1); continue;
      }
      setNote(''); return r.ok ? null : (r.j.error ?? 'Could not draft this pack.');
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
      setProg(`Drafting pack ${i + 1} of ${todo.length}`); const e = await draftOne(x.question_id); if (e && !stop.current) failed.push(e); await load();
    }
    setProg(''); setNote(''); if (failed.length) setErr(`${failed.length} of ${todo.length} packs could not be drafted. ${failed[0]}`); setBusy('');
  }
  // "Make me a viva": pick the questions, then run rounds until every slot is ready or stuck. Swaps first (instant), then up to 2 drafts at once (1 after Google has said it is busy).
  // Each question is tried a bounded number of times (the planner and the swap caps), so this always ends.
  async function makeViva() {
    // It picks a fresh set of questions, so never do that silently over a list that already has ready packs (the packs stay saved either way).
    if (qs.some(x => slotState(x, new Set()) === 'ready') && !window.confirm('Make me a viva picks a fresh set of questions and replaces your current list. Packs you already have stay saved. Continue?')) return;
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
      else if (review) setSwapMsg(m => `${m ? m + ' ' : ''}All ${slots.length} questions have packs. ${review} ${review > 1 ? 'are drafts' : 'is a draft'} waiting for your review.`);
      else setSwapMsg(m => `${m ? m + ' ' : ''}All ${slots.length} questions are ready.`);
    } finally { setNote(''); await load(); setBusy(''); setTimeout(() => setProg(''), 4000); }
  }
  async function start() { setBusy('start'); const r = await post(id, 'start', {}); if (!r.ok) { setErr(r.j.error); setBusy(''); return; } router.push(`/human/${id}/examiner`); }
  const makeInvite = async () => { const r = await post(id, 'invite', {}); if (r.ok) { setInv(r.j); setInvSt({ status: 'active', failed_attempts: 0 }); } };
  const ready = qs.length > 0 && qs.every(x => x.pack_status === 'approved');
  const copy = (t: string) => navigator.clipboard?.writeText(t);

  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-semibold text-navy">Prepare the viva</h1><Wave className="mt-2" />
        <p className="mt-3 max-w-3xl text-sm text-muted-foreground">These questions are recommended from your weak, improving and untested topics. {owner ? 'You' : 'The examiner'} can accept, replace, remove, add or reorder. Every question needs an approved reference pack before it can be used.</p></div>

      <div className="flex flex-wrap gap-2">
        {owner && <Button className="bg-navy" disabled={!!busy} onClick={makeViva}>{busy === 'makeviva' ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Zap className="mr-2 size-4" />}Make me a viva</Button>}
        <Button variant="outline" disabled={!!busy} onClick={() => act({ action: 'regenerate' })}>{busy === 'regenerate' ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}Regenerate recommendations</Button>
        <Button variant="outline" onClick={() => { setPicker({ mode: 'add' }); setTerm(''); }}><Plus className="mr-2 size-4" />Add a question</Button>
        {owner && <Button variant="outline" disabled={!!busy} onClick={draftAll}>{busy === 'draftall' ? <Loader2 className="mr-2 size-4 animate-spin" /> : <ShieldCheck className="mr-2 size-4" />}Draft all missing packs</Button>}
      </div>
      {swapMsg && <p role="status" className="rounded-lg border bg-white p-3 text-sm text-muted-foreground">{swapMsg}</p>}
      {err && <p role="alert" className="rounded-lg border border-destructive/40 bg-white p-3 text-sm text-destructive">{err}</p>}
      {(prog || note) && <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-3 text-sm text-muted-foreground"><p>{prog}{prog && note ? ' · ' : ''}{note}</p><Button size="sm" variant="outline" onClick={() => { stop.current = true; }}>Stop</Button></div>}

      {picker && <div className="rounded-xl border bg-white p-4">
        <div className="flex items-center gap-2"><Search className="size-4 text-muted-foreground" /><input autoFocus value={term} onChange={e => setTerm(e.target.value)} placeholder={picker.mode === 'add' ? 'Search the question bank to add…' : `Search a replacement for question ${picker.ord}…`} className="h-10 flex-1 rounded border px-3 text-sm" /><Button size="sm" variant="ghost" onClick={() => setPicker(null)}>Close</Button></div>
        <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto text-sm">{res.map(r => <li key={r.id}><button className="flex w-full items-start justify-between gap-3 rounded p-2 text-left hover:bg-accent/60" onClick={async () => { await act(picker.mode === 'add' ? { action: 'add', questionId: r.id } : { action: 'replace', ord: picker.ord, questionId: r.id }); setPicker(null); }}><span><span className="font-semibold text-navy">{r.topic_code}</span> {r.text.slice(0, 140)}</span><PackBadge s={r.pack_status} /></button></li>)}</ul></div>}

      <ol className="space-y-3">
        {qs.map(x => (
          <li key={x.ord} className="rounded-xl border bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1"><p className="text-xs font-medium uppercase tracking-wider text-brass">Question {x.ord} · {x.topic_code} {x.topic_title.slice(0, 60)}</p>
                <p className="mt-1 text-base font-medium text-navy">{x.text}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><StatusBadge status={x.mastery} /><span>{x.kind === 'supplied' ? 'Real surveyor/captain question' : 'Built from syllabus'}</span>{x.is_repeat && <span>· repeat</span>}<PackBadge s={x.pack_status} by={x.approved_by} /></div></div>
              <div className="flex flex-wrap gap-1">
                <Button size="icon" variant="ghost" aria-label="Move up" disabled={x.ord === 1 || !!busy} onClick={() => act({ action: 'move', ord: x.ord, dir: 'up' })}><ArrowUp className="size-4" /></Button>
                <Button size="icon" variant="ghost" aria-label="Move down" disabled={x.ord === qs.length || !!busy} onClick={() => act({ action: 'move', ord: x.ord, dir: 'down' })}><ArrowDown className="size-4" /></Button>
                <Button size="sm" variant="outline" onClick={() => { setPicker({ mode: 'replace', ord: x.ord }); setTerm(x.topic_code); }}>Replace</Button>
                <Button size="icon" variant="ghost" aria-label="Remove question" onClick={() => act({ action: 'remove', ord: x.ord })}><Trash2 className="size-4" /></Button>
                {owner && ((x.pack_status === 'draft' && x.pack_insufficient) || x.pack_status === 'rejected') && <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act({ action: 'swap', ord: x.ord })}>{busy === 'swap' ? <Loader2 className="mr-1 size-4 animate-spin" /> : null}Swap for another</Button>}
                {owner && (x.pack_status === 'draft'
                  ? <Button size="sm" className="bg-navy" onClick={() => setOpen(open === x.ord ? null : x.ord)}>{open === x.ord ? 'Hide pack' : 'Review pack'}</Button>
                  : x.pack_status === 'approved' ? <><Button size="sm" variant="outline" onClick={() => setOpen(open === x.ord ? null : x.ord)}>{open === x.ord ? 'Hide pack' : x.approved_by === 'auto' ? 'Check pack' : 'View pack'}</Button><Button size="sm" variant="outline" disabled={!!busy} onClick={() => draft(x.question_id)}>Draft a new version</Button></>
                  : <Button size="sm" className="bg-navy" disabled={!!busy} onClick={() => draft(x.question_id)}>{busy === 'draft' + x.question_id ? <Loader2 className="mr-1 size-4 animate-spin" /> : null}Draft pack</Button>)}
              </div></div>
            {open === x.ord && owner && (x.pack_status === 'draft' || x.pack_status === 'approved') && <PackReview id={id} qid={x.question_id} onDone={() => { setOpen(null); load(); }} />}
          </li>))}
      </ol>

      {owner && <section className="rounded-xl border bg-white p-5"><h2 className="font-serif text-xl text-navy">Invite a guest examiner (optional)</h2>
        <p className="mt-1 text-sm text-muted-foreground">One link for this viva only. It expires in 24 hours and works on the first browser that uses it. Send the 6-digit PIN by a different route. The guest sees only this viva.</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" onClick={makeInvite}>Create invitation</Button>
          {invSt && invSt.status !== 'revoked' && <Button variant="outline" onClick={async () => { await post(id, 'invite', { action: 'revoke' }); setInv(null); setInvSt({ status: 'revoked' }); }}>Revoke</Button>}</div>
        {inv && <div className="mt-3 space-y-2 rounded-lg bg-accent/50 p-3 text-sm"><p className="flex items-center gap-2 break-all"><b>Link:</b> {location.origin}{inv.path}<Button size="icon" variant="ghost" aria-label="Copy link" onClick={() => copy(location.origin + inv.path)}><Copy className="size-4" /></Button></p>
          <p className="flex items-center gap-2"><b>PIN:</b> <span className="tnum text-2xl tracking-[0.3em]">{inv.pin}</span><Button size="icon" variant="ghost" aria-label="Copy PIN" onClick={() => copy(inv.pin)}><Copy className="size-4" /></Button></p><p className="text-xs text-muted-foreground">The PIN is shown only now and cannot be looked up later.</p></div>}
        {invSt && !inv && <p className="mt-2 text-sm text-muted-foreground">Latest invitation: {invSt.status}{invSt.failed_attempts ? `, ${invSt.failed_attempts} wrong PIN attempt(s)` : ''}.</p>}</section>}

      <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4 shadow-md">
        <p className="text-sm text-muted-foreground">{ready ? `All ${qs.length} questions have approved packs${qs.some(x => x.approved_by === 'auto') ? ` (${qs.filter(x => x.approved_by === 'auto').length} approved automatically, you can check or un-approve any)` : ''}.` : `Every question needs an approved pack before you can start.${qs.some(x => x.pack_status === 'draft' && !x.pack_insufficient) ? ` ${qs.filter(x => x.pack_status === 'draft' && !x.pack_insufficient).length} need your review.` : ''}`} Arrangement: {arrangement === 'one' ? 'one device' : arrangement === 'two' ? 'two devices, same room' : 'remote'}.</p>
        <Button size="lg" className="bg-navy hover:bg-deep" disabled={!ready || !!busy} onClick={start}>{busy === 'start' ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}Lock questions and continue</Button></div>
    </div>
  );
}
