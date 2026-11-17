'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Loader2, Plus, X } from 'lucide-react';
import { vget, vpost } from './api';
import { Skeleton, useToast } from './ui';
import { cn } from '@/lib/utils';

type T = { id: number; title: string; notes: string | null; due: string | null; status: string; kind: string; href: string | null; auto: boolean };
const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const diff = (d: string, today: string) => Math.round((Date.parse(d) - Date.parse(today)) / 86400000);
const label = (d: string | null, today: string) => { if (!d) return 'No date'; const n = diff(d, today); return n < 0 ? `Overdue ${-n} d` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); };
const LINKS = [['', 'Nothing'], ['/voyage/setup', 'Setup'], ['/voyage/network', 'Network'], ['company', 'A company…']] as const;
const STEPS = [['#fit', 'Research'], ['#people', 'Find a contact'], ['#outreach', 'Email, call or LinkedIn']] as const;

export function TasksView() {
  const toast = useToast(); const [d, setD] = useState<any>(null); const [open, setOpen] = useState(false); const [showDone, setShowDone] = useState(false); const [err, setErr] = useState('');
  const [f, setF] = useState({ title: '', due: '', notes: '', link: '', companyId: '', step: '#outreach' });
  const load = useCallback(async () => { const r = await vget('tasks'); if (r.ok) setD(r.j); }, []); useEffect(() => { load(); }, [load]);
  const post = async (body: any) => { const r = await vpost('tasks', body); if (!r.ok) setErr(r.j.error ?? 'Something went wrong'); else setErr(''); await load(); return r.ok; };
  if (!d) return <div className="space-y-3"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>;
  const today: string = d.today; const sugg: T[] = d.open.filter((t: T) => t.status === 'suggested'); const todo: T[] = d.open.filter((t: T) => t.status === 'todo');
  const groups: [string, T[]][] = [['Overdue', todo.filter(t => t.due && t.due < today)], ['Today', todo.filter(t => t.due === today)], ['Next 7 days', todo.filter(t => t.due && t.due > today && t.due <= addDays(today, 7))], ['Later', todo.filter(t => t.due && t.due > addDays(today, 7))], ['No date', todo.filter(t => !t.due)]];
  const submit = async (e: React.FormEvent) => { e.preventDefault(); const href = f.link === 'company' ? (f.companyId ? `/voyage/companies/${f.companyId}${f.step}` : '') : f.link;
    if (await post({ action: 'add', title: f.title, due: f.due || undefined, notes: f.notes, href: href || undefined, companyId: f.link === 'company' && f.companyId ? Number(f.companyId) : undefined })) { setF({ title: '', due: '', notes: '', link: '', companyId: '', step: '#outreach' }); toast('Task added'); } };
  const chip = (on: boolean) => cn('rounded-full border px-3 py-1.5 text-sm font-bold', on ? 'border-[#0b3a5b] bg-[#0b3a5b] text-white' : 'border-[#cfe8f3] bg-white');
  const Title = ({ t }: { t: T }) => t.href ? <Link href={t.href} className="min-w-0 flex-1 break-words font-bold underline-offset-2 hover:underline">{t.title}</Link> : <span className="min-w-0 flex-1 break-words font-bold">{t.title}</span>;
  const Row = ({ t, done }: { t: T; done?: boolean }) => (
    <li className="flex items-start gap-3 rounded-2xl border border-[#cfe8f3] bg-white p-3"><button aria-label={done ? 'Mark not done' : 'Mark done'} aria-pressed={!!done} onClick={() => post({ action: 'done', id: t.id, done: !!done ? false : true })} className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border-2', done ? 'border-[#0a7f6c] bg-[#0a7f6c] text-white' : 'border-[#9bb7c8]')}>{done && <Check className="size-5" />}</button>
      <div className="min-w-0 flex-1"><div className={cn('flex flex-wrap items-start gap-2', done && 'line-through opacity-60')}><Title t={t} /></div>
        {t.notes && <p className="mt-0.5 text-xs text-[#4c7a94]">{t.notes}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs"><span className={cn('rounded-full px-2 py-0.5 font-bold', t.due && t.due < today && !done ? 'bg-[#ffe6df] text-[#c1452b]' : t.due === today && !done ? 'bg-[#fff0cc] text-[#8a6100]' : 'bg-[#eef6fa] text-[#4c7a94]')}>{label(t.due, today)}</span>
          {!done && <input type="date" aria-label="Change deadline" className="!min-h-9 !w-auto !py-0.5 text-xs" value={t.due ?? ''} onChange={e => post({ action: 'due', id: t.id, due: e.target.value || undefined })} />}
          {t.auto && <span className="text-[#4c7a94]">ticks itself when the work is done</span>}</div></div>
      {!done && <button aria-label="Remove task" className="grid size-8 shrink-0 place-items-center rounded-full text-[#4c7a94] hover:bg-[#eef6fa]" onClick={() => post({ action: 'delete', id: t.id })}><X className="size-4" /></button>}</li>);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="text-4xl">Tasks</h1><button className="v-btn coral" onClick={() => setOpen(v => !v)}><Plus className="size-4" />Add task</button></div>
      {err && <p role="alert" className="v-card p-3 text-sm font-bold text-[#c1452b]">{err}</p>}
      {open && <form onSubmit={submit} className="v-card space-y-3 p-4"><input required maxLength={200} placeholder="What needs doing?" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} autoFocus />
        <div><p className="mb-1 text-xs font-bold text-[#4c7a94]">Deadline</p><div className="flex flex-wrap items-center gap-2">{([['Today', 0], ['Tomorrow', 1], ['In a week', 7]] as const).map(([l, n]) => <button type="button" key={l} className={chip(f.due === addDays(today, n))} onClick={() => setF({ ...f, due: addDays(today, n) })}>{l}</button>)}<input type="date" aria-label="Pick a date" className="!w-auto" value={f.due} onChange={e => setF({ ...f, due: e.target.value })} /></div></div>
        <div className="grid gap-2 sm:grid-cols-3"><label className="text-xs font-bold">Link to<select value={f.link} onChange={e => setF({ ...f, link: e.target.value })}>{LINKS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          {f.link === 'company' && <><label className="text-xs font-bold">Company<select value={f.companyId} onChange={e => setF({ ...f, companyId: e.target.value })} required><option value="">Choose…</option>{d.companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="text-xs font-bold">Opens at<select value={f.step} onChange={e => setF({ ...f, step: e.target.value })}>{STEPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label></>}</div>
        <input placeholder="Note (optional)" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} /><button className="v-btn">Add to my list</button></form>}

      {sugg.length > 0 && <section aria-label="Suggested tasks"><h2 className="text-xl">Suggested <span className="text-base text-[#4c7a94]">({sugg.length})</span></h2><p className="text-sm text-[#4c7a94]">Made from your real records. Nothing joins your list until you add it.</p>
        <ul className="mt-2 space-y-2">{sugg.map(t => <li key={t.id} className="rounded-2xl border border-dashed border-[#0fb5ae] bg-[#f2fbfa] p-3"><div className="flex flex-wrap items-start gap-2"><Title t={t} /></div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs"><label className="flex items-center gap-1 font-bold">Deadline<input type="date" className="!min-h-9 !w-auto !py-0.5" value={t.due ?? ''} onChange={e => setD({ ...d, open: d.open.map((x: T) => x.id === t.id ? { ...x, due: e.target.value } : x) })} /></label>
            <button className="v-btn !min-h-11" onClick={() => post({ action: 'approve', id: t.id, due: t.due ?? undefined })}><Check className="size-4" />Add to my list</button><button className="v-btn ghost !min-h-11" onClick={() => post({ action: 'dismiss', id: t.id })}>Dismiss</button></div></li>)}</ul></section>}

      {groups.map(([name, list]) => list.length > 0 && <section key={name} aria-label={name}><h2 className={cn('text-xl', name === 'Overdue' && 'text-[#c1452b]')}>{name} <span className="text-base text-[#4c7a94]">({list.length})</span></h2><ul className="mt-2 space-y-2">{list.map(t => <Row key={t.id} t={t} />)}</ul></section>)}
      {!todo.length && !sugg.length && <p className="v-card p-8 text-center text-[#4c7a94]">Nothing to do right now. Add a task, or check back after you have worked on a company.</p>}
      {d.done.length > 0 && <section><button className="flex min-h-11 items-center gap-2 text-sm font-extrabold" aria-expanded={showDone} onClick={() => setShowDone(v => !v)}>Done ({d.done.length})<ChevronDown className={cn('size-4 transition-transform', showDone && 'rotate-180')} /></button>{showDone && <ul className="mt-2 space-y-2">{d.done.map((t: T) => <Row key={t.id} t={t} done />)}</ul>}</section>}
    </div>
  );
}
