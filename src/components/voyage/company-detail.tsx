'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Check, ChevronDown, ExternalLink, Loader2, Mail, MoreHorizontal, Phone, Search, Sparkles } from 'lucide-react';
import { EmailComposer, LinkedInHelper } from './composer';
import { ago, vget, vpost } from './api';
import { Skeleton, useToast } from './ui';

const STATUSES = ['New', 'Contacted', 'Follow-up 1', 'Follow-up 2', 'Quarterly re-touch', 'Replied', 'Interview', 'Placed', 'Declined'];
const EVT: Record<string, string> = { independently_verified: 'independently verified', company_claim: 'company claim', seafarer_anecdote: 'seafarer anecdote' };
const EST: Record<string, string> = { verified: 'verified', reported: 'reported by a source', unverified: 'unverified', guessed: 'GUESSED (unverified)', none: 'no email' };
type CType = 'initial' | 'followup1' | 'followup2' | 'retouch';
const CLABEL: Record<CType, string> = { initial: 'First email', followup1: 'Follow-up 1', followup2: 'Follow-up 2', retouch: 'Quarterly' };
const HASH_STEP: Record<string, number> = { fit: 1, people: 2, outreach: 3 };

// One accordion step: big tap target, number or tick, one-line summary. Body renders only while open.
function Step({ n, title, summary, tone = 'text-[#4c7a94]', done, open, onToggle, children }: { n: number; title: string; summary: string; tone?: string; done?: boolean; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <section id={`step-${n}`} className="v-card scroll-mt-16 overflow-hidden">
      <h2 className="m-0"><button type="button" aria-expanded={open} aria-controls={`step-body-${n}`} onClick={onToggle} className="flex min-h-16 w-full items-center gap-3 p-4 text-left sm:p-5">
        <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-extrabold ${done ? 'bg-[#0a7f6c] text-white' : open ? 'bg-[#0b3a5b] text-white' : 'bg-[#eaf7fd] text-[#4c7a94]'}`}>{done ? <Check className="size-5" /> : n}</span>
        <span className="min-w-0 flex-1"><span className="block text-xl">{title}</span><span className={`line-clamp-2 block text-sm font-bold ${tone}`}>{summary}</span></span>
        <ChevronDown aria-hidden className={`size-5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button></h2>
      {open && <div id={`step-body-${n}`} className="border-t border-[#cfe8f3] p-4 sm:p-5">{children}</div>}
    </section>
  );
}

export function CompanyDetail({ id }: { id: number }) {
  const sp = useSearchParams(); const toast = useToast();
  const q0 = sp.get('compose') as CType | null;
  // step: undefined = follow the suggested step, -1 = everything closed, otherwise the step Warren opened.
  const [step, setStep] = useState<number | undefined>(q0 ? 3 : undefined); const [d, setD] = useState<any>(null); const [busy, setBusy] = useState(''); const [msg, setMsg] = useState(''); const [more, setMore] = useState(false); const [aiMore, setAiMore] = useState(false);
  const [tab, setTab] = useState<'email' | 'linkedin' | 'record'>('email'); const [ftype, setFtype] = useState<CType | null>(q0 && q0 in CLABEL ? q0 : null);
  const [nc, setNc] = useState({ name: '', position: '', email: '', linkedin_url: '' }); const [log, setLog] = useState({ channel: 'phone', direction: 'in', text: '', status: '' });
  const load = useCallback(async () => { const r = await vget(`companies?id=${id}`); if (r.ok) setD(r.j); }, [id]); useEffect(() => { load(); }, [load]);
  useEffect(() => { const n = HASH_STEP[window.location.hash.slice(1)]; if (n) setStep(n); }, []);
  const goStep = (n: number) => { setStep(n); setTimeout(() => document.getElementById(`step-${n}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); };
  useEffect(() => { if (q0 && d) goStep(3); }, [!!d]); // eslint-disable-line
  const act = async (path: string, body: any, label: string) => { setBusy(label); setMsg(''); const r = await vpost(path, body); setBusy(''); if (!r.ok) setMsg(r.j.error ?? 'Something went wrong'); else if (r.j.added != null) setMsg(`${r.j.added} added${r.j.found != null ? ` of ${r.j.found} found` : ''}.${r.j.helpfulLinks?.length ? ' Helpful pages: ' + r.j.helpfulLinks.join(' · ') : ''}`); else if (r.j.note) setMsg(r.j.note); await load(); return r; };
  async function setStatus(status: string) { const old = d.company.status; if (status === old) return; await act('companies', { action: 'status', id, status }, 'st'); toast(`Moved to ${status}`, async () => { await vpost('companies', { action: 'status', id, status: old }); load(); }); }
  if (!d) return <div className="mx-auto max-w-3xl space-y-4"><Skeleton className="h-8 w-40" /><Skeleton className="h-16" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>;
  const c = d.company; const R = c.research?.criteria; const f = c.fleet ?? {}; const contacts: any[] = d.contacts;
  const fit: string = c.pref_override ?? c.pref_status; const detail: any[] = c.pref_detail ?? [];
  const fitLine = fit === 'meets' ? 'Fits your requirements' : fit === 'fails' ? `Does not fit: ${detail.filter(x => x.result === 'fails').map(x => x.requirement).join(', ') || 'your override'}` : `Fit unknown: ${detail.filter(x => x.result !== 'meets').map(x => x.requirement).join(', ') || 'not enough facts yet'}`;
  const fitTone = fit === 'meets' ? 'text-[#0a7f6c]' : fit === 'fails' ? 'text-[#c1452b]' : 'text-[#8a6100]';
  const withEmail = contacts.filter(k => k.email).length; const draft = d.messages.find((m: any) => m.status === 'draft' && m.direction === 'out');
  const nSent = d.messages.filter((m: any) => m.direction === 'out' && m.status === 'sent').length;
  const fitDone = !!c.researched_at || fit !== 'unknown';
  // The one suggested next move. Order matches the steps below.
  const FOLLOW: Record<string, CType> = { Contacted: 'followup1', 'Follow-up 1': 'followup2', 'Follow-up 2': 'retouch', 'Quarterly re-touch': 'retouch' };
  const next: { text: string; step: number; type?: CType } | null = draft ? { text: 'Finish your unsent draft', step: 3, type: draft.type }
    : c.status === 'New' ? (!fitDone ? { text: 'Check if this company fits (research it)', step: 1 } : !contacts.length ? { text: 'Find a contact', step: 2 } : !withEmail ? { text: 'Add or verify an email address', step: 2 } : { text: 'Write the first email', step: 3, type: 'initial' })
    : FOLLOW[c.status] ? { text: `Write ${CLABEL[FOLLOW[c.status]].toLowerCase()} when it is due`, step: 3, type: FOLLOW[c.status] } : null;
  const cur = next?.step ?? 4; const openStep = step === undefined ? cur : step; const ft = ftype ?? next?.type ?? 'initial';
  const toggle = (n: number) => setStep(openStep === n ? -1 : n);
  const timeline = [
    ...d.messages.map((m: any) => ({ t: m.sent_at ?? m.created_at, kind: 'msg', m })),
    ...d.history.map((h: any) => ({ t: h.at, kind: 'status', h })),
    ...(d.events ?? []).map((e: any) => ({ t: e.at, kind: 'event', e })),
  ].sort((a, b) => +new Date(b.t) - +new Date(a.t));
  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-6">
      <Link href="/voyage/companies" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold"><ArrowLeft className="size-4" />Companies</Link>
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h1 className="break-words text-3xl sm:text-4xl">{c.name}</h1><p className="mt-1 break-words text-sm text-[#4c7a94]">{c.website ? <a className="inline-block py-2 underline" href={c.website.startsWith('http') ? c.website : `https://${c.website}`} target="_blank" rel="noreferrer">{c.website}</a> : 'No website recorded'}{c.warm && <b> · Warm re-approach</b>}{c.deprioritised && <b> · Deprioritised</b>}{c.stopped && <b> · Follow-ups stopped</b>}</p></div>
        <button aria-label="More options" aria-expanded={more} className="v-btn ghost !min-h-11 !px-3" onClick={() => setMore(v => !v)}><MoreHorizontal className="size-5" /></button></div>
      <div className="grid max-w-md grid-cols-2 gap-3"><label className="text-sm font-bold">Status<select className="!min-h-11" value={c.status} onChange={e => setStatus(e.target.value)}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="text-sm font-bold">Your tier<select className="!min-h-11" value={c.tier ?? ''} onChange={e => act('companies', { action: 'tier', id, tier: e.target.value }, 'tier')}><option value="">Not set</option><option value="1">Tier 1</option><option value="2">Tier 2</option><option value="3">Tier 3</option></select></label></div>
      {more && <div className="v-card space-y-1 p-4 text-sm"><label className="flex min-h-9 items-center gap-2"><input type="checkbox" className="!w-auto" checked={c.stopped} onChange={e => act('companies', { action: 'update', id, stopped: e.target.checked }, 'u')} />Stop follow-ups for this company</label><label className="flex min-h-9 items-center gap-2"><input type="checkbox" className="!w-auto" checked={c.deprioritised} onChange={e => act('companies', { action: 'update', id, deprioritised: e.target.checked }, 'u')} />Deprioritised (kept, just lower)</label><label className="flex min-h-9 items-center gap-2"><input type="checkbox" className="!w-auto" checked={c.warm} onChange={e => act('companies', { action: 'update', id, warm: e.target.checked }, 'u')} />Previously approached (warm)</label>
        <label className="mt-2 block text-xs font-bold">Override the fit check<select value={c.pref_override ?? ''} onChange={e => act('companies', { action: 'update', id, pref_override: e.target.value }, 'o')}><option value="">No override</option><option value="meets">Treat as fitting my requirements</option><option value="fails">Treat as not fitting</option></select></label>
        <label className="mt-2 block text-xs font-bold">Notes<textarea defaultValue={c.notes ?? ''} rows={3} onBlur={e => act('companies', { action: 'update', id, notes: e.target.value }, 'n')} /></label></div>}

      {next && <div className="v-card flex items-center justify-between gap-3 border-l-4 border-[#ff6b4a] p-4"><div className="min-w-0"><p className="text-xs font-extrabold uppercase tracking-wider text-[#4c7a94]">Next</p><p className="font-bold">{next.text}</p></div><button className="v-btn coral shrink-0" onClick={() => { if (next.type) { setFtype(next.type); setTab('email'); } goStep(next.step); }}>Go</button></div>}
      {msg && <p role="status" className="v-card p-3 text-sm">{msg}</p>}

      <Step n={1} title="Check fit" summary={fitLine + (c.pref_override ? ' (your override)' : '')} tone={fitTone} done={fitDone} open={openStep === 1} onToggle={() => toggle(1)}>
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-[#4c7a94]">{c.researched_at ? `Researched ${ago(c.researched_at)}` : 'Not researched yet.'}</p><button className="v-btn" disabled={!!busy} onClick={() => act('companies', { action: 'research', id }, 'r')}>{busy === 'r' ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{c.researched_at ? 'Research again' : 'Research this company'}</button></div>
        {detail.length > 0 && <ul className="mt-3 space-y-1.5 text-sm">{detail.map((x, i) => <li key={i} className="flex gap-2">{x.result === 'meets' ? <Check className="mt-0.5 size-4 shrink-0 text-[#0a7f6c]" /> : <AlertTriangle className={`mt-0.5 size-4 shrink-0 ${x.result === 'fails' ? 'text-[#c1452b]' : 'text-[#8a6100]'}`} />}<span><b>{x.requirement}</b>: {x.why}</span></li>)}</ul>}
        {!c.researched_at ? <p className="mt-3 text-sm text-[#4c7a94]">Research gathers sourced evidence on pay, safety, stability and crew welfare. Nothing is guessed.</p> : <>
          <div className="mt-3 rounded-2xl bg-[#eef7fb] p-4 text-sm"><p><b>AI recommendation:</b> {c.ai_tier ? `Tier ${c.ai_tier}` : 'no tier'} <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold">{c.ai_tier_status}</span> {c.ai_tier && c.tier !== c.ai_tier && <button className="ml-1 inline-flex min-h-9 items-center font-bold underline" onClick={() => act('companies', { action: 'accept_ai_tier', id }, 't')}>Use this tier</button>}</p>
            <p className={`mt-1 ${aiMore ? '' : 'line-clamp-2'}`}>{c.ai_tier_reason}</p>{(c.ai_tier_reason?.length > 140 || c.research?.missing?.length > 0) && <button className="mt-1 inline-flex min-h-9 items-center text-xs font-bold underline" onClick={() => setAiMore(v => !v)}>{aiMore ? 'Show less' : 'Show more'}</button>}
            {aiMore && c.research?.missing?.length > 0 && <p className="mt-1 text-[#8a6100]">Missing: {c.research.missing.join('; ')}</p>}<p className="mt-1 text-xs text-[#4c7a94]">Your tier stays yours; the AI&apos;s is kept separately.</p></div>
          <details className="mt-3 text-sm"><summary className="flex min-h-11 cursor-pointer items-center font-bold">Evidence behind it</summary><div className="mt-2 grid gap-4 md:grid-cols-2">{['pay', 'safety', 'stability', 'welfare'].map(k => <div key={k} className="rounded-2xl border border-[#cfe8f3] p-4"><h3 className="text-lg">{k === 'pay' ? 'Pay and reputation' : k === 'safety' ? 'Safety and vessel condition' : k === 'stability' ? 'Reputation and stability' : 'Crew welfare and conditions'}</h3>
            <p className="text-xs font-bold text-[#4c7a94]">Evidence: {R?.[k]?.sufficiency ?? 'none'}</p><p className="mt-1">{R?.[k]?.summary || 'Nothing established.'}</p>
            <ul className="mt-2 space-y-2">{(R?.[k]?.findings ?? []).map((x: any, i: number) => <li key={i}>{x.claim} <span className="rounded-full bg-[#fff0cc] px-2 py-0.5 text-[10px] font-bold text-[#8a6100]">{EVT[x.type]}</span> {x.sources?.slice(0, 2).map((s: any, j: number) => <a key={j} href={s.uri} target="_blank" rel="noreferrer" className="ml-1 text-xs underline">source</a>)}</li>)}</ul></div>)}</div></details></>}
        {fit === 'unknown' && <details className="mt-1 text-sm"><summary className="flex min-h-11 cursor-pointer items-center font-bold">Add facts I know</summary><p className="text-xs text-[#4c7a94]">Only fill what you are sure of. Your requirements themselves live in Setup.</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{[['pay_min', 'Monthly pay (min)'], ['pay_currency', 'Pay currency'], ['avg_age', 'Avg fleet age (yrs)'], ['contract_months', 'Contract (months)'], ['leave_ratio', 'Leave ratio'], ['trading_areas', 'Trading areas (comma list)'], ['flags', 'Flags (comma list)']].map(([k, l]) => <label key={k} className="text-xs font-bold">{l}<input defaultValue={Array.isArray(f[k]) ? f[k].join(', ') : f[k] ?? ''} onBlur={e => { const raw = e.target.value.trim(); const v = ['trading_areas', 'flags'].includes(k) ? raw.split(',').map(x => x.trim()).filter(Boolean) : (['pay_min', 'avg_age', 'contract_months'].includes(k) ? (raw === '' ? '' : Number(raw)) : raw); act('companies', { action: 'update', id, fleet: { [k]: v, source: 'entered by Warren' } }, 'f'); }} /></label>)}</div></details>}
      </Step>

      <Step n={2} title="Find a contact" summary={contacts.length ? `${contacts.length} ${contacts.length === 1 ? 'person' : 'people'} · ${withEmail} with an email` : 'No contacts yet'} done={withEmail > 0} open={openStep === 2} onToggle={() => toggle(2)}>
        <div className="flex flex-wrap gap-2 text-sm"><button className="v-btn ghost" disabled={!!busy} onClick={() => act('contacts', { action: 'website', companyId: id }, 'w')}>{busy === 'w' ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}Search the company website</button><button className="v-btn ghost" disabled={!!busy} onClick={() => act('contacts', { action: 'hunter_search', companyId: id }, 'h')}>{busy === 'h' && <Loader2 className="size-4 animate-spin" />}Hunter</button></div>
        <ul className="mt-3 space-y-2">{contacts.map(k => <li key={k.id} className="rounded-2xl border border-[#cfe8f3] p-3 text-sm"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 break-words"><b>{k.name ?? 'Unnamed'}</b>{k.position && `, ${k.position}`}<br />{k.email ?? <i>no email yet</i>} <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${k.email_status === 'verified' ? 'bg-[#d8f7ee] text-[#0a7f6c]' : k.email_status === 'guessed' ? 'bg-[#ffe6df] text-[#c1452b]' : 'bg-[#fff0cc] text-[#8a6100]'}`}>{EST[k.email_status]}</span><br /><span className="text-xs text-[#4c7a94]">Source: {k.source}{k.email_source ? ` · ${k.email_source}` : ''}{k.linkedin_url && <> · <a href={k.linkedin_url} target="_blank" rel="noreferrer" className="underline">LinkedIn</a></>}</span>{k.notes && <><br /><span className="text-xs">{k.notes}</span></>}</div>
          <div className="flex flex-wrap gap-1 text-xs">{k.email && k.email_status !== 'verified' && <button className="v-btn ghost" onClick={() => act('contacts', { action: 'hunter_verify', contactId: k.id }, 'v')}>Verify (Hunter)</button>}{k.email && k.email_status !== 'verified' && <button className="v-btn ghost" onClick={() => act('contacts', { action: 'edit', id: k.id, email_status: 'verified' }, 'mv')}>I have confirmed it</button>}<button className="v-btn ghost" onClick={() => act('contacts', { action: 'delete', id: k.id }, 'd')}>Remove</button></div></div></li>)}{!contacts.length && <p className="text-sm text-[#4c7a94]">No contacts yet. Nothing is invented: use the buttons above, LinkedIn, or add one by hand.</p>}</ul>
        <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={async e => { e.preventDefault(); await act('contacts', { action: 'add', companyId: id, ...nc, email_status: 'unverified' }, 'ac'); setNc({ name: '', position: '', email: '', linkedin_url: '' }); }}>{(['name', 'position', 'email', 'linkedin_url'] as const).map(k => <input key={k} placeholder={k === 'linkedin_url' ? 'LinkedIn URL' : k[0].toUpperCase() + k.slice(1)} value={nc[k]} onChange={e => setNc({ ...nc, [k]: e.target.value })} />)}<button className="v-btn sm:col-span-2">Add contact</button></form>
        <details className="mt-2 text-sm"><summary className="flex min-h-11 cursor-pointer items-center font-bold">Last resort: suggest an email pattern (unverified)</summary><GuessForm onGo={(name: string, position: string) => act('contacts', { action: 'guess', companyId: id, name, position }, 'g')} /></details>
      </Step>

      <Step n={3} title="Write and send" summary={draft ? 'You have an unsent draft' : nSent ? `${nSent} sent so far` : withEmail ? 'Ready to write the first email' : 'Needs a contact with an email first'} tone={draft ? 'text-[#8a6100]' : undefined} done={nSent > 0 && !draft} open={openStep === 3} onToggle={() => toggle(3)}>
        <div className="flex flex-wrap gap-2">{([['email', 'Email', Mail], ['linkedin', 'LinkedIn', ExternalLink], ['record', 'Record a call', Phone]] as const).map(([k, l, I]) => <button key={k} className={`v-btn ${tab === k ? '' : 'ghost'}`} aria-pressed={tab === k} onClick={() => setTab(k)}><I className="size-4" />{l}</button>)}</div>
        {tab === 'email' && <div className="mt-4"><div className="mb-3 flex flex-wrap gap-2 text-sm">{(Object.keys(CLABEL) as CType[]).map(t => <button key={t} className={`v-btn !min-h-11 ${ft === t ? 'coral' : 'ghost'}`} aria-pressed={ft === t} onClick={() => setFtype(t)}>{CLABEL[t]}</button>)}</div><EmailComposer key={ft} company={{ id, name: c.name }} contacts={contacts} type={ft} onDone={load} /></div>}
        {tab === 'linkedin' && <div className="mt-4"><LinkedInHelper company={{ id, name: c.name }} contacts={contacts} onDone={load} /></div>}
        {tab === 'record' && <form className="mt-4 grid gap-2 sm:grid-cols-2" onSubmit={async e => { e.preventDefault(); await act('outreach', { action: 'log', companyId: id, ...log, status: log.status || undefined }, 'log'); setLog({ ...log, text: '' }); toast('Saved to history'); }}>
          <select value={log.channel} onChange={e => setLog({ ...log, channel: e.target.value })}><option value="phone">Phone call</option><option value="whatsapp">WhatsApp</option><option value="interview">Interview</option><option value="note">Note</option></select><select value={log.direction} onChange={e => setLog({ ...log, direction: e.target.value })}><option value="in">They contacted me</option><option value="out">I contacted them</option></select>
          <textarea className="sm:col-span-2" rows={3} placeholder="What was said or agreed" value={log.text} onChange={e => setLog({ ...log, text: e.target.value })} /><select value={log.status} onChange={e => setLog({ ...log, status: e.target.value })}><option value="">Leave the status as it is</option>{STATUSES.map(s => <option key={s}>{s}</option>)}</select><button className="v-btn">Save to history</button></form>}
      </Step>

      <Step n={4} title="History" summary={timeline.length ? `${timeline.length} ${timeline.length === 1 ? 'item' : 'items'}, newest first` : 'Nothing yet'} open={openStep === 4} onToggle={() => toggle(4)}>
        <ul className="space-y-2 border-l-2 border-[#cfe8f3] pl-3 text-sm sm:pl-4">{timeline.map(x => x.kind === 'msg' ? (
          <li key={'m' + x.m.id} className="rounded-2xl border border-[#cfe8f3] p-3"><div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs font-bold text-[#4c7a94]"><span>{x.m.direction === 'in' ? 'Received' : 'Sent'} · {x.m.channel} · {x.m.type}{x.m.status === 'draft' ? ' · DRAFT (not sent)' : x.m.status === 'failed' ? ' · FAILED, not sent' : x.m.status === 'needs_review' ? ' · needs your review' : ''}</span><span>{x.m.sent_at ? new Date(x.m.sent_at).toLocaleString('en-IN') : `created ${ago(x.m.created_at)}`}{x.m.cv_id ? ` · CV #${x.m.cv_id}` : ''}</span></div>{x.m.subject && <p className="break-words font-bold">{x.m.subject}</p>}<p className="mt-1 whitespace-pre-wrap break-words">{(x.m.final_body ?? x.m.draft ?? '').slice(0, 700)}</p>{x.m.error && <p className="text-xs text-[#c1452b]">{x.m.error}</p>}</li>
        ) : x.kind === 'status' ? (
          <li key={'s' + x.h.id} className="text-xs text-[#4c7a94]">{new Date(x.h.at).toLocaleString('en-IN')}: {x.h.old_status ?? 'start'} → <b>{x.h.new_status}</b> ({x.h.source}){x.h.notes ? ` · ${x.h.notes}` : ''}</li>
        ) : (<li key={'e' + x.e.id} className="text-xs text-[#4c7a94]">{new Date(x.e.at).toLocaleString('en-IN')}: {x.e.text}</li>))}{!timeline.length && <li className="list-none text-[#4c7a94]">Nothing yet.</li>}</ul>
      </Step>
    </div>
  );
}
function GuessForm({ onGo }: { onGo: (n: string, p: string) => void }) { const [n, setN] = useState(''); const [p, setP] = useState(''); return <div className="mt-2 flex flex-wrap gap-2"><input className="max-w-xs" placeholder="Person's full name" value={n} onChange={e => setN(e.target.value)} /><input className="max-w-xs" placeholder="Position (optional)" value={p} onChange={e => setP(e.target.value)} /><button className="v-btn ghost" onClick={() => n && onGo(n, p)}>Add as a GUESS</button><p className="w-full text-xs text-[#4c7a94]">It will be saved as &quot;guessed, unverified&quot; and cannot be used to send until you confirm it.</p></div>; }
