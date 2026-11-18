'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, Check, Columns3, Loader2, Plus, Search, SlidersHorizontal, Sparkles, Table2, X } from 'lucide-react';
import { ago, RANK, STATUS_COLOR, vget, vpost } from './api';
import { Empty, Skeleton, fadeUp, useToast } from './ui';
import { cn } from '@/lib/utils';
import { companyKey } from '@/lib/voyage/names';

const STATUSES = ['New', 'Contacted', 'Follow-up 1', 'Follow-up 2', 'Quarterly re-touch', 'Replied', 'Interview', 'Placed', 'Declined'];
const FIT: Record<string, [string, string]> = { meets: ['Fits', 'bg-[#d8f7ee] text-[#0a7f6c]'], fails: ['Does not fit', 'bg-[#ffe6df] text-[#c1452b]'], unknown: ['Fit unknown', 'bg-[#eef6fa] text-[#4c7a94]'] };

function Card({ c, board }: { c: any; board?: boolean }) {
  const fit = c.pref_override ?? c.pref_status;
  return (
    <motion.div layout layoutId={'co' + c.id} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} whileHover={{ y: -2 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}>
      <Link href={`/voyage/companies/${c.id}`} className="v-card block p-4">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-lg font-extrabold">{c.name}</p>{!board && <p className="text-xs text-[#4c7a94]">{c.tier ? `Tier ${c.tier}` : c.ai_tier ? `AI suggests Tier ${c.ai_tier}` : 'No tier'} · {c.contacts} contact{c.contacts === 1 ? '' : 's'}{c.last_out ? ` · last sent ${ago(c.last_out)}` : ''}</p>}</div>
          {!board && <span className="shrink-0 rounded-full px-3 py-1 text-xs font-extrabold text-white" style={{ background: STATUS_COLOR[c.status] }}>{c.status}</span>}</div>
        <div className="mt-2 flex flex-wrap gap-1 text-[10px] font-bold"><span className={cn('rounded-full px-2 py-0.5', FIT[fit][1])}>{FIT[fit][0]}</span>{board && c.tier && <span className="rounded-full bg-[#eaf7fd] px-2 py-0.5">Tier {c.tier}</span>}{c.warm && <span className="rounded-full bg-[#fff0cc] px-2 py-0.5 text-[#8a6100]">Warm</span>}{c.deprioritised && <span className="rounded-full bg-[#eef6fa] px-2 py-0.5">Deprioritised</span>}{c.stopped && <span className="rounded-full bg-[#ffe6df] px-2 py-0.5 text-[#c1452b]">Stopped</span>}{!c.contacts && c.status === 'New' && <span className="rounded-full bg-[#fff6e6] px-2 py-0.5 text-[#8a6100]">Needs contacts</span>}</div>
      </Link>
    </motion.div>
  );
}

// Everything the search found, as one list. Tick what you want, then add or dismiss the ticked ones in one go.
function Checklist({ cands, have, onAdd, onDismiss }: { cands: any[]; have: Map<string, string>; onAdd: (ids: number[]) => void; onDismiss: (ids: number[]) => void }) {
  const [sel, setSel] = useState<Set<number>>(new Set()); const ids = cands.map(c => c.id); const picked = ids.filter(i => sel.has(i));
  const toggle = (id: number) => setSel(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const run = (fn: (ids: number[]) => void) => { fn(picked); setSel(new Set()); };
  if (!cands.length) return <Empty title="All reviewed" text="No more unreviewed companies. Press the button again to look for more." />;
  const dupOf = (c: any) => have.get(companyKey(c.name));
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold text-[#4c7a94]">{cands.length} found{picked.length ? ` · ${picked.length} ticked` : ''}</p>
        <div className="flex gap-2 text-sm font-bold"><button className="min-h-11 px-2 underline" onClick={() => setSel(new Set(ids))}>Select all</button><button className="min-h-11 px-2 underline" onClick={() => setSel(new Set())}>Select none</button></div></div>
      <ul className="mt-1 space-y-2 pb-24">{cands.map(c => { const on = sel.has(c.id); const dup = dupOf(c); return (
        <li key={c.id}><label className={cn('flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-colors', on ? 'border-[#0b3a5b] bg-[#eaf7fd]' : 'border-[#cfe8f3] bg-white')}>
          <input type="checkbox" className="mt-1 !size-6 !w-6 shrink-0 accent-[#0b3a5b]" checked={on} onChange={() => toggle(c.id)} aria-label={`Select ${c.name}`} />
          <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><b className="break-words text-base">{c.name}</b><span className="rounded-full bg-[#fff0cc] px-2 py-0.5 text-[10px] font-bold text-[#8a6100]">unverified</span>{dup && <span className="rounded-full bg-[#ffe6df] px-2 py-0.5 text-[10px] font-bold text-[#c1452b]">Already on your list as {dup}</span>}</span>
            {c.website && <span className="block break-all text-xs text-[#4c7a94]">{c.website}</span>}
            {c.why && <span className="mt-1 block text-sm">{c.why}</span>}
            {(c.sources ?? []).length > 0 && <span className="mt-1 block text-xs">{(c.sources ?? []).slice(0, 3).map((x: any, i: number) => <a key={i} className="mr-3 inline-flex min-h-9 items-center underline" href={x.uri} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}>source {i + 1}</a>)}</span>}</span></label></li>); })}</ul>
      <div className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#cfe8f3] bg-white/95 p-3 shadow-lg backdrop-blur lg:bottom-4"> {/* fixed, not sticky: the panel around it hides overflow */}
        <span className="text-sm font-bold">{picked.length ? `${picked.length} selected` : 'Tick the ones you want'}</span>
        <span className="flex gap-2"><button className="v-btn ghost" disabled={!picked.length} onClick={() => run(onDismiss)}><X className="size-4" />Dismiss selected</button><button className="v-btn coral" disabled={!picked.length} onClick={() => run(onAdd)}><Check className="size-4" />Add selected</button></span></div>
    </div>
  );
}

export function CompaniesView() {
  const sp = useSearchParams(); const router = useRouter(); const toast = useToast();
  const [cs, setCs] = useState<any[] | null>(null); const [view, setView] = useState<'table' | 'board'>(sp.get('view') === 'board' ? 'board' : 'table'); const [sort, setSort] = useState<{ k: string; dir: 1 | -1 }>({ k: 'name', dir: 1 }); const [f, setF] = useState({ q: '', tier: '', status: '', fit: '', noc: sp.get('filter') === 'nocontacts' });
  const [fopen, setFopen] = useState(false); const [find, setFind] = useState(sp.get('find') === '1'); const [cands, setCands] = useState<any[]>([]); const [busy, setBusy] = useState(false); const [fmsg, setFmsg] = useState(''); const [addOpen, setAddOpen] = useState(false); const [add, setAdd] = useState({ name: '', website: '', tier: '' }); const [amsg, setAmsg] = useState('');
  const load = useCallback(async () => { const r = await vget('companies'); if (r.ok) setCs(r.j.companies); }, []); const loadC = useCallback(async () => { const r = await vget('discover'); if (r.ok) setCands(r.j.candidates); }, []);
  useEffect(() => { load(); loadC(); }, [load, loadC]);
  async function search() { setBusy(true); setFmsg(''); const r = await vpost('discover', { action: 'find' }); setBusy(false); setFmsg(r.ok ? `${r.j.added} new, ${r.j.duplicatesSkipped} duplicates skipped.` : r.j.error); loadC(); }
  async function move(c: any, status: string) { const old = c.status; await vpost('companies', { action: 'status', id: c.id, status }); load(); toast(`${c.name} moved to ${status}`, async () => { await vpost('companies', { action: 'status', id: c.id, status: old }); load(); }); }
  if (!cs) return <div className="space-y-3"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>;
  const list = cs.filter(c => (!f.q || c.name.toLowerCase().includes(f.q.toLowerCase())) && (!f.tier || (f.tier === 'none' ? !c.tier : c.tier === f.tier)) && (!f.status || c.status === f.status) && (!f.fit || (c.pref_override ?? c.pref_status) === f.fit) && (!f.noc || (!c.contacts && c.status === 'New')));
  const val = (c: any, k: string): any => k === 'name' ? c.name.toLowerCase() : k === 'tier' ? (c.tier ?? '9') : k === 'status' ? RANK[c.status] : k === 'fit' ? ['meets', 'unknown', 'fails'].indexOf(c.pref_override ?? c.pref_status) : k === 'contacts' ? c.contacts : (c.last_out ? new Date(c.last_out).getTime() : 0);
  const rows = [...list].sort((a, b) => (val(a, sort.k) > val(b, sort.k) ? 1 : val(a, sort.k) < val(b, sort.k) ? -1 : 0) * sort.dir);
  const th = (k: string, l: string, cls = '') => <th scope="col" aria-sort={sort.k === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} className={cn('px-3 py-2 text-left text-xs font-extrabold uppercase tracking-wide text-[#4c7a94]', cls)}><button className="inline-flex items-center gap-1 uppercase" onClick={() => setSort(s => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : 1 }))}>{l}{sort.k === k && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}</button></th>;
  const have = new Map(cs.map(c => [companyKey(c.name), c.name] as [string, string]));
  const nAct = [f.tier, f.status, f.fit, f.noc].filter(Boolean).length; const clear = () => setF({ ...f, tier: '', status: '', fit: '', noc: false });
  const chip = (on: boolean) => cn('rounded-full border px-3 py-1.5 text-sm font-bold transition-colors', on ? 'border-[#0b3a5b] bg-[#0b3a5b] text-white' : 'border-[#cfe8f3] bg-white hover:bg-[#eaf7fd]');
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="text-4xl">Companies</h1><div className="flex gap-2"><button className="v-btn coral" onClick={() => setFind(v => !v)}><Sparkles className="size-4" /><span className="hidden sm:inline">Find more companies</span><span className="sm:hidden">Find</span></button><button className="v-btn ghost" onClick={() => setAddOpen(v => !v)}><Plus className="size-4" /><span className="hidden sm:inline">Add one</span><span className="sm:hidden">Add</span></button></div></div>
      <AnimatePresence initial={false}>{addOpen && <motion.form key="add" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden" onSubmit={async e => { e.preventDefault(); const r = await vpost('companies', { action: 'add', ...add }); setAmsg(r.ok ? 'Added.' : r.j.error); if (r.ok) { toast(`${add.name} added`); setAdd({ name: '', website: '', tier: '' }); load(); } }}><div className="v-card grid gap-2 p-4 sm:grid-cols-4"><input className="sm:col-span-2" placeholder="Company name" value={add.name} onChange={e => setAdd({ ...add, name: e.target.value })} required /><input placeholder="Website (optional)" value={add.website} onChange={e => setAdd({ ...add, website: e.target.value })} /><button className="v-btn">Add</button>{amsg && <p className="text-sm sm:col-span-4">{amsg}</p>}</div></motion.form>}</AnimatePresence>
      <AnimatePresence initial={false}>{find && <motion.section key="find" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden"><div className="v-card p-5"><p className="text-sm text-[#4c7a94]">Searches the web only when you press the button. Companies shown come from real results with sources, never ones you already have, and nothing is added until you say so.</p>
        <button className="v-btn mt-3" onClick={search} disabled={busy}>{busy ? <><Loader2 className="size-4 animate-spin" />Searching…</> : <><Search className="size-4" />Search for companies</>}</button>{fmsg && <p className="mt-2 text-sm font-semibold">{fmsg}</p>}
        <div className="mt-5"><Checklist cands={cands} have={have}
          onAdd={async ids => { const before = cands; setCands(cs => cs.filter(x => !ids.includes(x.id))); const r = await vpost('discover', { action: 'add_many', ids }); if (r.ok) { toast(`${r.j.added} ${r.j.added === 1 ? 'company' : 'companies'} added to your list${r.j.duplicates ? `, ${r.j.duplicates} already there` : ''}`); load(); } else { setCands(before); toast(r.j.error ?? 'Could not add them. They are back in the list.'); } }}
          onDismiss={async ids => { const before = cands; setCands(cs => cs.filter(x => !ids.includes(x.id))); const r = await vpost('discover', { action: 'dismiss_many', ids }); if (!r.ok) { setCands(before); toast(r.j.error ?? 'Could not dismiss them. They are back in the list.'); return; } toast(`${ids.length} dismissed`, async () => { await vpost('discover', { action: 'restore', ids }); loadC(); }); }} /></div></div></motion.section>}</AnimatePresence>

      <div className="flex flex-wrap items-center gap-2"><div className="relative min-w-48 flex-1"><Search className="absolute left-3 top-3 size-4 text-[#4c7a94]" /><input className="!pl-9" placeholder="Search companies" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} /></div>
        <button className={cn(chip(fopen || nAct > 0), 'flex items-center gap-1 sm:hidden')} aria-expanded={fopen} onClick={() => setFopen(v => !v)}><SlidersHorizontal className="size-4" />Filters{nAct > 0 && ` ${nAct}`}</button>
        <div className="flex rounded-full border border-[#cfe8f3] bg-white p-1" role="group" aria-label="View">{([['table', Table2, 'Table'], ['board', Columns3, 'Board']] as const).map(([k, I, l]) => <button key={k} onClick={() => { setView(k); router.replace(k === 'board' ? '/voyage/companies?view=board' : '/voyage/companies'); }} aria-pressed={view === k} className={cn('relative flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold', view === k && 'text-white')}>{view === k && <motion.span layoutId="viewpill" className="absolute inset-0 rounded-full bg-[#0b3a5b]" />}<I className="relative size-4" /><span className="relative">{l}</span></button>)}</div></div>
      {nAct > 0 && !fopen && <p className="flex flex-wrap items-center gap-2 text-sm font-bold sm:hidden">{[f.tier && (f.tier === 'none' ? 'No tier' : `Tier ${f.tier}`), f.noc && 'Needs contacts', f.fit && FIT[f.fit][0], f.status].filter(Boolean).join(' · ')}<button className="underline" onClick={clear}>Clear</button></p>}
      <div className={cn('flex-wrap gap-2', fopen ? 'flex' : 'hidden', 'sm:flex')}>{['', '1', '2', '3', 'none'].map(t => <button key={t} className={chip(f.tier === t)} onClick={() => setF({ ...f, tier: t })}>{t === '' ? 'All tiers' : t === 'none' ? 'No tier' : `Tier ${t}`}</button>)}<button className={chip(f.noc)} onClick={() => setF({ ...f, noc: !f.noc })}>Needs contacts</button>{(['meets', 'fails', 'unknown'] as const).map(k => <button key={k} className={chip(f.fit === k)} onClick={() => setF({ ...f, fit: f.fit === k ? '' : k })}>{FIT[k][0]}</button>)}{view === 'table' && <select className="!w-auto" aria-label="Status" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="">All statuses</option>{STATUSES.map(s => <option key={s}>{s}</option>)}</select>}{nAct > 0 && <button className="px-2 text-sm font-bold underline" onClick={clear}>Clear</button>}</div>
      <p className="text-sm text-[#4c7a94]">{list.length} of {cs.length}.<span className="hidden sm:inline"> Companies that stop fitting your preferences are only flagged, never deleted.</span></p>
      <LayoutGroup>{view === 'table' ? <motion.div {...fadeUp} className="v-card overflow-x-auto p-0"><table className="w-full min-w-[34rem] text-sm"><thead className="border-b border-[#cfe8f3]"><tr>{th('name', 'Company')}{th('tier', 'Tier')}{th('status', 'Status')}{th('fit', 'Fit', 'hidden sm:table-cell')}{th('contacts', 'People', 'hidden md:table-cell')}{th('last', 'Last sent', 'hidden md:table-cell')}</tr></thead>
          <tbody>{rows.map(c => { const fit = c.pref_override ?? c.pref_status; return (<tr key={c.id} onClick={() => router.push(`/voyage/companies/${c.id}`)} className="cursor-pointer border-b border-[#eaf3f8] last:border-0 hover:bg-[#eaf7fd]">
            <td className="px-3 py-3"><Link href={`/voyage/companies/${c.id}`} onClick={e => e.stopPropagation()} className="font-extrabold">{c.name}</Link><span className="ml-2 inline-flex gap-1 align-middle text-[10px] font-bold">{c.warm && <span className="rounded-full bg-[#fff0cc] px-2 py-0.5 text-[#8a6100]">Warm</span>}{c.deprioritised && <span className="rounded-full bg-[#eef6fa] px-2 py-0.5">Low</span>}{c.stopped && <span className="rounded-full bg-[#ffe6df] px-2 py-0.5 text-[#c1452b]">Stopped</span>}</span></td>
            <td className="px-3 py-3">{c.tier ? `T${c.tier}` : c.ai_tier ? <span title="AI suggestion" className="text-[#4c7a94]">T{c.ai_tier}?</span> : '–'}</td>
            <td className="px-3 py-3"><span className="whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-extrabold text-white" style={{ background: STATUS_COLOR[c.status] }}>{c.status}</span></td>
            <td className="hidden px-3 py-3 sm:table-cell"><span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold', FIT[fit][1])}>{FIT[fit][0]}</span></td>
            <td className="hidden px-3 py-3 md:table-cell">{c.contacts || <span className="text-[#8a6100]">none</span>}</td>
            <td className="hidden px-3 py-3 text-[#4c7a94] md:table-cell">{c.last_out ? ago(c.last_out) : '–'}</td></tr>); })}</tbody></table>{!rows.length && <div className="p-4"><Empty title="Nothing matches" text="Try clearing a filter." /></div>}</motion.div>
        : <div className="flex gap-3 overflow-x-auto pb-3">{STATUSES.map(s => { const l = list.filter(c => c.status === s); return (<div key={s} className="v-card w-64 shrink-0 p-3"><p className="flex items-center gap-2 text-sm font-extrabold"><i className="size-3 rounded-full" style={{ background: STATUS_COLOR[s] }} />{s} <span className="text-[#4c7a94]">{l.length}</span></p>
          <ul className="mt-2 space-y-2"><AnimatePresence>{l.map(c => <li key={c.id}><Card c={c} board /><select aria-label={`Move ${c.name}`} className="mt-1 !rounded-full !py-1 text-xs" value={c.status} onChange={e => move(c, e.target.value)}>{STATUSES.map(x => <option key={x}>{x}</option>)}</select></li>)}</AnimatePresence></ul></div>); })}</div>}</LayoutGroup>
    </div>
  );
}
