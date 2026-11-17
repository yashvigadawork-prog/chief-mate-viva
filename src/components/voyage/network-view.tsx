'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Copy, Loader2, MessageCircle, Phone, Plus, Users } from 'lucide-react';
import { ago, vget, vpost } from './api';
import { Skeleton, useToast } from './ui';
import { cleanPhone, telHref, waHref } from '@/lib/voyage/phone';
import { fill, greetName } from '@/lib/voyage/template';
import { cn } from '@/lib/utils';

const REL: Record<string, string> = { shipmate: 'Ex-shipmate', senior: 'Senior officer', batchmate: 'Batchmate', crewing: 'Crewing or office contact', friend_family: 'Friend or family', other: 'Other' };
const ST: Record<string, string> = { new: 'Not contacted', messaged: 'Messaged', spoke: 'Spoke', lead: 'Gave a lead', intro: 'Introduced me', no_response: 'No response' };
const TONE: Record<string, string> = { new: 'bg-[#eef6fa] text-[#4c7a94]', messaged: 'bg-[#e3f3fb] text-[#0b5f86]', spoke: 'bg-[#d8f7ee] text-[#0a7f6c]', lead: 'bg-[#fff0cc] text-[#8a6100]', intro: 'bg-[#fff0cc] text-[#8a6100]', no_response: 'bg-[#f1f1f1] text-[#666]' };

function Person({ p, companies, tpl, reload }: { p: any; companies: any[]; tpl: string; reload: () => void }) {
  const toast = useToast(); const [e, setE] = useState({ works_at: p.works_at ?? '', companyId: p.company_id ?? '', phone: p.phone ?? '', linkedin_url: p.linkedin_url ?? '', offered: p.offered ?? '', notes: p.notes ?? '' }); const [nx, setNx] = useState({ text: '', due: '' });
  const ph = cleanPhone(p.phone); const msg = fill(tpl, { name: greetName(p.name), company: p.works_at || p.company_name || '' }); const wa = ph && waHref(ph, msg);
  const post = async (body: any, ok?: string) => { const r = await vpost('network', { id: p.id, ...body }); if (!r.ok) toast(r.j.error ?? 'Something went wrong'); else { if (ok) toast(ok); reload(); } return r.ok; };
  return (
    <li id={`p${p.id}`} className="v-card scroll-mt-20 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-lg font-extrabold">{p.name}</p><p className="text-xs text-[#4c7a94]">{REL[p.relation]}{(p.company_name || p.works_at) && <> · works at {p.company_id ? <Link className="underline" href={`/voyage/companies/${p.company_id}`}>{p.company_name}</Link> : p.works_at}</>}{p.last_contacted && ` · last contact ${ago(p.last_contacted)}`}</p></div>
        <select aria-label={`Status for ${p.name}`} className={cn('!w-auto !rounded-full !py-1 text-xs font-extrabold', TONE[p.status])} value={p.status} onChange={x => post({ action: 'status', status: x.target.value })}>{Object.entries(ST).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        {ph && <a className="v-btn ghost !min-h-11 !px-3 text-xs" href={telHref(ph)}><Phone className="size-4" />Call</a>}
        {wa ? <a className="v-btn !min-h-11 !px-3 text-xs" href={wa} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />WhatsApp with message</a> : ph && <span className="text-xs text-[#8a6100]">add the country code (+91…) for WhatsApp</span>}
        <button className="v-btn ghost !min-h-11 !px-3 text-xs" onClick={async () => { await navigator.clipboard?.writeText(msg); toast('Message copied'); }}><Copy className="size-4" />Copy message</button>
        {p.status === 'new' && <button className="v-btn ghost !min-h-11 !px-3 text-xs" onClick={() => post({ action: 'status', status: 'messaged' }, 'Marked as messaged')}>I have messaged them</button>}
        {p.linkedin_url && <a className="text-xs font-bold underline" href={p.linkedin_url} target="_blank" rel="noreferrer">LinkedIn</a>}</div>
      {p.offered && <p className="mt-2 rounded-xl bg-[#fff6e6] p-2 text-xs"><b>They offered:</b> {p.offered}</p>}
      <details className="mt-2 text-sm"><summary className="flex min-h-11 cursor-pointer items-center font-bold">Details and next step</summary>
        <form className="mt-1 grid gap-2 sm:grid-cols-2" onSubmit={async ev => { ev.preventDefault(); await post({ action: 'edit', ...e, companyId: e.companyId || null }, 'Saved'); }}>
          <label className="text-xs font-bold">Works at (any company)<input value={e.works_at} onChange={x => setE({ ...e, works_at: x.target.value })} /></label>
          <label className="text-xs font-bold">Same as a company on my list<select value={e.companyId} onChange={x => setE({ ...e, companyId: x.target.value })}><option value="">None</option>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="text-xs font-bold">Phone or WhatsApp<input type="tel" placeholder="+91 98765 43210" value={e.phone} onChange={x => setE({ ...e, phone: x.target.value })} /></label>
          <label className="text-xs font-bold">LinkedIn URL<input value={e.linkedin_url} onChange={x => setE({ ...e, linkedin_url: x.target.value })} /></label>
          <label className="text-xs font-bold sm:col-span-2">What they offered or said<input value={e.offered} onChange={x => setE({ ...e, offered: x.target.value })} /></label>
          <label className="text-xs font-bold sm:col-span-2">Notes<textarea rows={2} value={e.notes} onChange={x => setE({ ...e, notes: x.target.value })} /></label>
          <button className="v-btn sm:col-span-2">Save details</button></form>
        <form className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]" onSubmit={async ev => { ev.preventDefault(); if (await post({ action: 'next', ...nx }, 'Task added')) setNx({ text: '', due: '' }); }}>
          <input required placeholder="Next step, e.g. Ask about openings" value={nx.text} onChange={x => setNx({ ...nx, text: x.target.value })} /><input required type="date" aria-label="Date for the next step" value={nx.due} onChange={x => setNx({ ...nx, due: x.target.value })} /><button className="v-btn ghost">Add as task</button></form>
        <button className="mt-3 min-h-11 text-xs font-bold text-[#c1452b] underline" onClick={() => { if (confirm(`Remove ${p.name} from your network?`)) post({ action: 'delete' }, 'Removed'); }}>Remove this person</button></details>
    </li>
  );
}

export function NetworkView() {
  const toast = useToast(); const [d, setD] = useState<any>(null); const [mode, setMode] = useState<'' | 'one' | 'many'>(''); const [flt, setFlt] = useState(''); const [busy, setBusy] = useState(false);
  const [one, setOne] = useState({ name: '', relation: 'shipmate', works_at: '', phone: '' }); const [many, setMany] = useState({ names: '', relation: 'shipmate' });
  const load = useCallback(async () => { const r = await vget('network'); if (r.ok) setD(r.j); }, []); useEffect(() => { load(); }, [load]);
  useEffect(() => { const h = window.location.hash; if (d && h.startsWith('#p')) document.getElementById(h.slice(1))?.scrollIntoView(); }, [!!d]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <div className="space-y-3"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>;
  const people: any[] = d.people.filter((p: any) => !flt || p.status === flt);
  const go = async (body: any, okMsg: string, after: () => void) => { setBusy(true); const r = await vpost('network', body); setBusy(false); if (!r.ok) toast(r.j.error ?? 'Something went wrong'); else { toast(okMsg); after(); load(); } };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-4xl">Network</h1><p className="mt-1 max-w-xl text-sm text-[#4c7a94]">People you know who may hear of a Second Officer job. You send every message yourself. The wording comes from Setup, under Message templates.</p></div>
        <div className="flex gap-2"><button className="v-btn coral" onClick={() => setMode(mode === 'one' ? '' : 'one')}><Plus className="size-4" />Add person</button><button className="v-btn ghost" onClick={() => setMode(mode === 'many' ? '' : 'many')}><Users className="size-4" /><span className="hidden sm:inline">Paste a list</span><span className="sm:hidden">List</span></button></div></div>
      <details className="v-card p-4 text-sm"><summary className="flex min-h-11 cursor-pointer items-center font-bold">Who could help? Think of</summary><ul className="mt-1 list-disc space-y-1 pl-5 text-[#4c7a94]"><li>Ex-shipmates, especially anyone now in an office job</li><li>Senior officers and masters you sailed under</li><li>Batchmates and people from your training days</li><li>Crewing or marine managers who already know you</li><li>Friends and family who work in shipping</li></ul><p className="mt-2 text-[#4c7a94]">Asking for an introduction, or whether they hear of openings, is easier to say yes to than asking for a job.</p></details>
      {mode === 'one' && <form className="v-card grid gap-2 p-4 sm:grid-cols-2" onSubmit={ev => { ev.preventDefault(); go({ action: 'add', ...one }, `${one.name} added`, () => setOne({ ...one, name: '', works_at: '', phone: '' })); }}>
        <input required placeholder="Name" value={one.name} onChange={e => setOne({ ...one, name: e.target.value })} autoFocus /><select aria-label="How you know them" value={one.relation} onChange={e => setOne({ ...one, relation: e.target.value })}>{Object.entries(REL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <input placeholder="Works at (optional)" value={one.works_at} onChange={e => setOne({ ...one, works_at: e.target.value })} /><input type="tel" placeholder="Phone or WhatsApp, e.g. +91 98765 43210" value={one.phone} onChange={e => setOne({ ...one, phone: e.target.value })} /><button className="v-btn sm:col-span-2" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Add</button></form>}
      {mode === 'many' && <form className="v-card space-y-2 p-4" onSubmit={ev => { ev.preventDefault(); go({ action: 'bulk', ...many }, 'People added', () => { setMany({ ...many, names: '' }); setMode(''); }); }}>
        <textarea required rows={6} placeholder={'One name per line, e.g.\nRahul Sharma\nCapt. D. Menon'} value={many.names} onChange={e => setMany({ ...many, names: e.target.value })} /><div className="flex flex-wrap items-center gap-2"><select aria-label="How you know them" className="!w-auto" value={many.relation} onChange={e => setMany({ ...many, relation: e.target.value })}>{Object.entries(REL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className="v-btn" disabled={busy}>Add them all</button><span className="text-xs text-[#4c7a94]">You can add phone numbers and details to each person afterwards.</span></div></form>}
      {d.people.length > 0 && <div className="flex flex-wrap items-center gap-2"><select aria-label="Filter by status" className="!w-auto" value={flt} onChange={e => setFlt(e.target.value)}><option value="">All ({d.people.length})</option>{Object.entries(ST).map(([k, l]) => <option key={k} value={k}>{l} ({d.people.filter((p: any) => p.status === k).length})</option>)}</select></div>}
      <ul className="space-y-3">{people.map(p => <Person key={p.id} p={p} companies={d.companies} tpl={d.tpl} reload={load} />)}</ul>
      {!d.people.length && <p className="v-card p-8 text-center text-[#4c7a94]">Nobody yet. Start with a pasted list of names.</p>}
    </div>
  );
}
