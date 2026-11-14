'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Plus, Search } from 'lucide-react';
import { EmailComposer } from './composer';
import { ago, STATUS_COLOR, vget, vpost } from './api';

const STATUSES = ['New', 'Contacted', 'Follow-up 1', 'Follow-up 2', 'Quarterly re-touch', 'Replied', 'Interview', 'Placed', 'Declined'];
const PREF: Record<string, string> = { meets: 'Meets requirements', fails: 'Does not meet', unknown: 'Cannot verify yet' };
const PCOL: Record<string, string> = { meets: 'bg-[#d8f7ee] text-[#0a7f6c]', fails: 'bg-[#ffe6df] text-[#c1452b]', unknown: 'bg-[#eef6fa] text-[#4c7a94]' };

export function CompaniesView() {
  const [cs, setCs] = useState<any[] | null>(null); const [f, setF] = useState({ q: '', tier: '', status: '', pref: '' }); const [add, setAdd] = useState({ name: '', website: '', tier: '', warm: false }); const [msg, setMsg] = useState('');
  const load = useCallback(async () => { const r = await vget('companies'); if (r.ok) setCs(r.j.companies); }, []); useEffect(() => { load(); }, [load]);
  if (!cs) return <p className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Loading…</p>;
  const list = cs.filter(c => (!f.q || c.name.toLowerCase().includes(f.q.toLowerCase())) && (!f.tier || (f.tier === 'none' ? !c.tier : c.tier === f.tier)) && (!f.status || c.status === f.status) && (!f.pref || (c.pref_override ?? c.pref_status) === f.pref));
  return (
    <div className="space-y-5"><h1 className="text-4xl">Company Directory</h1>
      <form className="v-card grid gap-2 p-4 sm:grid-cols-5" onSubmit={async e => { e.preventDefault(); const r = await vpost('companies', { action: 'add', ...add }); setMsg(r.ok ? 'Added.' : r.j.error); if (r.ok) setAdd({ name: '', website: '', tier: '', warm: false }); load(); }}>
        <input className="sm:col-span-2" placeholder="Add a company by hand" value={add.name} onChange={e => setAdd({ ...add, name: e.target.value })} required /><input placeholder="Website (optional)" value={add.website} onChange={e => setAdd({ ...add, website: e.target.value })} /><select value={add.tier} onChange={e => setAdd({ ...add, tier: e.target.value })}><option value="">Tier: not set</option><option value="1">Tier 1</option><option value="2">Tier 2</option><option value="3">Tier 3</option></select><button className="v-btn"><Plus className="size-4" />Add</button>{msg && <p className="text-sm sm:col-span-5">{msg}</p>}</form>
      <div className="grid gap-2 sm:grid-cols-4"><div className="relative"><Search className="absolute left-3 top-3 size-4 text-[#4c7a94]" /><input className="!pl-9" placeholder="Search" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} /></div>
        <select value={f.tier} onChange={e => setF({ ...f, tier: e.target.value })}><option value="">All tiers</option><option value="1">Tier 1</option><option value="2">Tier 2</option><option value="3">Tier 3</option><option value="none">No tier</option></select><select value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="">All statuses</option>{STATUSES.map(s => <option key={s}>{s}</option>)}</select><select value={f.pref} onChange={e => setF({ ...f, pref: e.target.value })}><option value="">Any requirement result</option>{Object.entries(PREF).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <p className="text-sm text-[#4c7a94]">{list.length} of {cs.length} companies. Nothing is ever deleted when it stops matching your requirements; it is only flagged.</p>
      <ul className="grid gap-3 md:grid-cols-2">{list.map(c => { const pr = c.pref_override ?? c.pref_status; return (
        <li key={c.id}><Link href={`/voyage/companies/${c.id}`} className="v-card block p-4 transition-transform hover:-translate-y-0.5"><div className="flex items-start justify-between gap-2"><div><p className="text-lg font-extrabold">{c.name}</p><p className="text-xs text-[#4c7a94]">{c.tier ? `Tier ${c.tier}` : c.ai_tier ? `AI suggests Tier ${c.ai_tier} (${c.ai_tier_status})` : 'No tier yet'} · {c.contacts} contact{c.contacts === 1 ? '' : 's'} · {c.researched_at ? `researched ${ago(c.researched_at)}` : 'not researched'}</p></div><span className="shrink-0 rounded-full px-3 py-1 text-xs font-extrabold text-white" style={{ background: STATUS_COLOR[c.status] }}>{c.status}</span></div>
          <div className="mt-2 flex flex-wrap gap-1 text-[10px] font-bold"><span className={`rounded-full px-2 py-0.5 ${PCOL[pr]}`}>{PREF[pr]}{c.pref_override ? ' (override)' : ''}</span>{c.warm && <span className="rounded-full bg-[#fff0cc] px-2 py-0.5 text-[#8a6100]">Warm re-approach</span>}{c.deprioritised && <span className="rounded-full bg-[#eef6fa] px-2 py-0.5">Deprioritised</span>}{c.stopped && <span className="rounded-full bg-[#ffe6df] px-2 py-0.5 text-[#c1452b]">Follow-ups stopped</span>}</div></Link></li>); })}</ul></div>
  );
}

export function FindView() {
  const [cands, setC] = useState<any[]>([]); const [busy, setBusy] = useState(false); const [res, setRes] = useState<any>(null); const [err, setErr] = useState(''); const [adding, setAdding] = useState<number | null>(null);
  const load = useCallback(async () => { const r = await vget('discover'); if (r.ok) setC(r.j.candidates); }, []); useEffect(() => { load(); }, [load]);
  async function find() { setBusy(true); setErr(''); setRes(null); const r = await vpost('discover', { action: 'find' }); setBusy(false); if (r.ok) setRes(r.j); else setErr(r.j.error); load(); }
  return (
    <div className="space-y-5"><div><h1 className="text-4xl">Find More Companies</h1><p className="mt-1 max-w-2xl text-sm text-[#4c7a94]">Only runs when you press the button. It searches the web, lists companies named in real results (with the sources), skips ones you already have, and waits for you to add them. Target: roughly 20 to 50 new names a week; press it as often as you want.</p></div>
      <button className="v-btn coral text-base" onClick={find} disabled={busy}>{busy ? <><Loader2 className="size-5 animate-spin" />Searching…</> : 'FIND MORE COMPANIES'}</button>
      {res && <p className="v-card p-3 text-sm font-semibold">{res.added} new, {res.duplicatesSkipped} duplicates skipped.</p>}{err && <p role="alert" className="v-card p-3 text-sm text-[#c1452b]">{err}</p>}
      <ul className="space-y-3">{cands.map(c => <li key={c.id} className="v-card flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><p className="text-lg font-extrabold">{c.name} <span className="rounded-full bg-[#fff0cc] px-2 py-0.5 text-[10px] text-[#8a6100]">newly discovered, unverified</span></p><p className="text-sm">{c.why}</p><p className="text-xs">{c.website && <span>{c.website} · </span>}{(c.sources ?? []).slice(0, 2).map((s: any, i: number) => <a key={i} className="underline" href={s.uri} target="_blank" rel="noreferrer">source {i + 1} </a>)}</p></div>
        <div className="flex gap-2"><button className="v-btn" disabled={adding === c.id} onClick={async () => { setAdding(c.id); await vpost('discover', { action: 'add', id: c.id }); setAdding(null); load(); }}>Add to my list</button><button className="v-btn ghost" onClick={async () => { await vpost('discover', { action: 'dismiss', id: c.id }); load(); }}>Dismiss</button></div></li>)}{!cands.length && <p className="text-sm text-[#4c7a94]">No unreviewed discoveries.</p>}</ul></div>
  );
}

export function ContactsView() {
  const [cs, setCs] = useState<any[] | null>(null); const [u, setU] = useState<any>(null); const [msg, setMsg] = useState('');
  const load = useCallback(async () => { const [a, b] = await Promise.all([vget('companies'), vget('settings')]); if (a.ok) setCs(a.j.companies); if (b.ok) setU({ usage: b.j.usage, keys: b.j.keys }); }, []); useEffect(() => { load(); }, [load]);
  if (!cs || !u) return <p className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Loading…</p>;
  const tools = (['apollo', 'hunter'] as const).map(p => { const x = u.usage[p]; return <div key={p} className="v-card p-4"><h3 className="text-lg capitalize">{p}</h3>{!x.configured ? <p className="text-sm text-[#c1452b]">No API key set. Falls back to LinkedIn, websites and manual research.</p> : <><p className="text-sm">Used this month: <b>{x.used}</b>{x.allowance != null && <> of {x.allowance} · <b>{x.remaining}</b> left</>} <span className="rounded-full bg-[#eef6fa] px-2 py-0.5 text-[10px] font-bold">{x.source === 'provider' ? 'from the provider' : 'estimate'}</span></p>{x.note && <p className="text-xs text-[#4c7a94]">{x.note}</p>}{x.resetAt && <p className="text-xs">Resets {new Date(x.resetAt).toLocaleDateString('en-IN')}</p>}{x.remaining != null && x.remaining <= 0 && <p className="text-sm font-bold text-[#c1452b]">Used up. Use LinkedIn, websites or manual research.</p>}</>}{p === 'hunter' && x.configured && <button className="v-btn ghost mt-2" onClick={async () => { const r = await vpost('contacts', { action: 'hunter_balance' }); setMsg(r.ok ? `Hunter: ${r.j.used} used of ${r.j.available}` : r.j.error); load(); }}>Check Hunter balance</button>}</div>; });
  const need = cs.filter(c => !c.contacts && !c.stopped && c.status !== 'Declined' && c.status !== 'Placed').sort((a, b) => (a.tier ?? '9').localeCompare(b.tier ?? '9'));
  return (
    <div className="space-y-5"><h1 className="text-4xl">Contact Research</h1><p className="max-w-3xl text-sm text-[#4c7a94]">LinkedIn is the main route, done by you in your own account. Apollo and Hunter are used while their free credits last, Tier 1 first. A guessed address is a last resort and is never treated as verified.</p>
      <div className="grid gap-3 md:grid-cols-2">{tools}</div>{msg && <p className="v-card p-3 text-sm">{msg}</p>}
      <section className="v-card p-5"><h2 className="text-xl">Companies with no contacts yet ({need.length})</h2><ul className="mt-3 space-y-2">{need.map(c => <li key={c.id} className="flex items-center justify-between gap-2 rounded-2xl bg-[#eef7fb] p-3 text-sm"><span><b>{c.name}</b> {c.tier && `· Tier ${c.tier}`}</span><Link href={`/voyage/companies/${c.id}`} className="v-btn">Find contacts</Link></li>)}{!need.length && <p className="text-sm text-[#4c7a94]">Every active company has at least one contact.</p>}</ul></section></div>
  );
}

export function PipelineView() {
  const [cs, setCs] = useState<any[] | null>(null); const load = useCallback(async () => { const r = await vget('companies'); if (r.ok) setCs(r.j.companies); }, []); useEffect(() => { load(); }, [load]);
  if (!cs) return <p className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Loading…</p>;
  return (
    <div className="space-y-4"><h1 className="text-4xl">Outreach Pipeline</h1><p className="text-sm text-[#4c7a94]">Move any company to any column at any time (calls, WhatsApp and referrals do not follow email order). Every move is recorded.</p>
      <div className="flex gap-3 overflow-x-auto pb-3">{STATUSES.map(s => { const l = cs.filter(c => c.status === s); return (
        <div key={s} className="v-card w-64 shrink-0 p-3"><p className="flex items-center gap-2 text-sm font-extrabold"><i className="size-3 rounded-full" style={{ background: STATUS_COLOR[s] }} />{s} <span className="text-[#4c7a94]">{l.length}</span></p>
          <ul className="mt-2 space-y-2">{l.map(c => <li key={c.id} className="rounded-2xl bg-[#f1f9fd] p-2 text-sm"><Link href={`/voyage/companies/${c.id}`} className="font-bold underline">{c.name}</Link><select className="mt-1 !py-1 text-xs" value={c.status} onChange={async e => { await vpost('companies', { action: 'status', id: c.id, status: e.target.value }); load(); }}>{STATUSES.map(x => <option key={x}>{x}</option>)}</select></li>)}</ul></div>); })}</div></div>
  );
}

export function FollowupsView() {
  const [d, setD] = useState<any>(null); const [open, setOpen] = useState<string | null>(null); const [cos, setCos] = useState<Record<number, any[]>>({}); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { setBusy(true); const r = await vget('home'); if (r.ok) setD(r.j); setBusy(false); }, []); useEffect(() => { load(); }, [load]);
  async function openIt(f: any) { const k = f.companyId + f.type; if (!cos[f.companyId]) { const r = await vget(`companies?id=${f.companyId}`); setCos(x => ({ ...x, [f.companyId]: r.j.contacts })); } setOpen(open === k ? null : k); }
  if (!d) return <p className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Checking dates…</p>;
  return (
    <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-4xl">Follow-ups</h1><button className="v-btn ghost" onClick={load} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Refresh</button></div>
      <p className="max-w-3xl text-sm text-[#4c7a94]">Day 7 first follow-up, Day 21 second, then a short reminder about every 90 days. These are only prepared when you open this page. You review, edit and send each one yourself.</p>
      <ul className="space-y-3">{d.due.map((f: any) => { const k = f.companyId + f.type; return <li key={k} className="v-card p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-lg font-extrabold">{f.name}</p><p className="text-sm">{f.label} · {f.daysSince} days since {f.type === 'retouch' ? 'your last message' : 'the first email'}{f.overdueDays > 0 && <b className="text-[#fb8c00]"> · {f.overdueDays} days overdue</b>}</p></div><button className="v-btn coral" onClick={() => openIt(f)}>{open === k ? 'Close' : 'Prepare draft'}</button></div>
        {open === k && cos[f.companyId] && <div className="mt-4"><EmailComposer company={{ id: f.companyId, name: f.name }} contacts={cos[f.companyId]} type={f.type} onDone={load} /></div>}</li>; })}
        {!d.due.length && <p className="v-card p-5 text-sm text-[#4c7a94]">Nothing is due right now.</p>}</ul></div>
  );
}

export function LogView() {
  const [d, setD] = useState<any>(null); useEffect(() => { vget('home?sync=0').then(r => setD(r.j)); }, []);
  if (!d) return <p className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Loading…</p>;
  return (<div className="space-y-4"><h1 className="text-4xl">Captain&apos;s Log</h1><p className="text-sm text-[#4c7a94]">Every line here was written because something really happened.</p>
    <ul className="v-card divide-y divide-[#e3f1f8]">{d.log.map((l: any) => <li key={l.id} className="flex gap-4 p-4 text-sm"><span className="w-28 shrink-0 text-xs text-[#4c7a94]">{new Date(l.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span><span>{l.company_id ? <Link className="underline" href={`/voyage/companies/${l.company_id}`}>{l.text}</Link> : l.text}</span></li>)}{!d.log.length && <li className="p-4 text-[#4c7a94]">Empty so far.</li>}</ul></div>);
}
