'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Award, Flag, Loader2, Mail, MessageCircle, RefreshCw, Search, Trophy } from 'lucide-react';
import { CountUp } from '@/components/bits';
import { ago, vget } from './api';
import { RouteMap } from './route-map';
import { GettingStarted } from './getting-started';
import { Burst, Skeleton, fadeUp } from './ui';

const BADGES: Record<string, string> = { first_contact: 'First contact made', ports_10: '10 ports visited', first_reply: 'First reply landed', first_interview: 'First interview secured', contacted_25: '25 companies contacted', first_placement: 'First placement achieved' };

// The single most useful thing to do right now, in priority order. Everything is derived from real records.
function nextAction(d: any) {
  if (d.review.length) return { tone: '#ffb300', title: `${d.review.length} repl${d.review.length === 1 ? 'y needs' : 'ies need'} your eyes`, text: 'These emails could not be matched with confidence. Check them first.', cta: 'Review', href: `/voyage/companies/${d.review[0].company_id}` };
  if (d.due.length) { const f = d.due[0]; return { tone: '#fb8c00', title: `${f.label} for ${f.name}`, text: f.overdueDays > 0 ? `${f.overdueDays} days overdue. A draft is ready for you to edit and send.` : 'Due now. A draft is ready for you to edit and send.', cta: 'Prepare it', href: `/voyage/companies/${f.companyId}?compose=${f.type}` }; }
  if (d.drafts.length) return { tone: '#29b6f6', title: `You have ${d.drafts.length} unsent draft${d.drafts.length === 1 ? '' : 's'}`, text: `Start with ${d.drafts[0].name}.`, cta: 'Open draft', href: `/voyage/companies/${d.drafts[0].company_id}?compose=${d.drafts[0].type}` };
  if (!d.cv) return { tone: '#ff6b4a', title: 'Upload your CV', text: 'Every application carries the same CV, so nothing can be sent without it.', cta: 'Open Setup', href: '/voyage/setup#cv' };
  if (!d.gmail.connected) return { tone: '#ff6b4a', title: 'Connect Gmail', text: 'Needed to send applications and to spot replies.', cta: 'Open Setup', href: '/voyage/setup#gmail' };
  if (d.ready.length) return { tone: '#0fb5ae', title: `Ready to approach ${d.ready[0].name}`, text: 'It has a contact with an email. Draft your first message.', cta: 'Draft email', href: `/voyage/companies/${d.ready[0].id}?compose=initial` };
  if (d.needContacts.length) return { tone: '#0fb5ae', title: `Find someone at ${d.needContacts[0].name}`, text: 'No contact yet. Search their website, or look on LinkedIn yourself.', cta: 'Find contacts', href: `/voyage/companies/${d.needContacts[0].id}#people` };
  return { tone: '#8e6bd9', title: 'Discover new companies', text: 'Your list is worked through. Find more ports for the route.', cta: 'Find companies', href: '/voyage/companies?find=1' };
}

export function TodayView() {
  const [d, setD] = useState<any>(null); const [busy, setBusy] = useState(false); const [burst, setBurst] = useState(0);
  const load = useCallback(async (sync = true) => { setBusy(true); const r = await vget(`home?sync=${sync ? 1 : 0}`); if (r.ok) { setD(r.j);
    const seen: string[] = JSON.parse(localStorage.getItem('voyage_seen') ?? 'null') ?? r.j.milestones.map((m: any) => m.key); const keys = r.j.milestones.map((m: any) => m.key); // first visit: nothing counts as new
    const replies = r.j.byStatus.Replied + r.j.byStatus.Interview + r.j.byStatus.Placed; const lastReplies = Number(localStorage.getItem('voyage_replies') ?? replies);
    if (keys.some((k: string) => !seen.includes(k)) || replies > lastReplies) setBurst(b => b + 1);
    localStorage.setItem('voyage_seen', JSON.stringify(keys)); localStorage.setItem('voyage_replies', String(replies)); } setBusy(false); }, []);
  useEffect(() => { load(true); }, [load]);
  if (!d) return <div className="space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-40" /><Skeleton className="h-64" /></div>;
  const c = d.companies; const contacted = c.filter((x: any) => x.status !== 'New').length; const act = nextAction(d);
  const stat = (l: string, v: number, I: any, tone: string, i: number) => <motion.div {...fadeUp} transition={{ delay: 0.1 + i * 0.06 }} className="v-card p-4"><I className="size-6" style={{ color: tone }} /><p className="mt-2 text-3xl font-extrabold"><CountUp value={v} decimals={0} /></p><p className="text-xs font-bold text-[#4c7a94]">{l}</p></motion.div>;
  return (
    <div className="space-y-6"><Burst fire={burst} />
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-bold text-[#0fb5ae]">Second Officer · bulk carriers and container ships</p><h1 className="text-4xl">Today</h1></div>
        <button className="v-btn ghost" onClick={() => load(true)} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}Check replies and dates</button></div>
      <GettingStarted where="today" />
      {d.tasks && (d.tasks.overdue + d.tasks.today + d.tasks.suggested > 0) && <section className="v-card p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl">Tasks due</h2><Link href="/voyage/tasks" className="text-sm font-bold underline">All tasks</Link></div>
        {d.tasks.top.length > 0 ? <ul className="mt-3 space-y-2 text-sm">{d.tasks.top.map((t: any) => <li key={t.id}><Link href={t.href ?? '/voyage/tasks'} className="flex items-center justify-between gap-2 rounded-2xl bg-[#eaf7fd] p-3 hover:bg-[#dcf0fa]"><span className="min-w-0 break-words"><b>{t.title}</b></span><span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${t.due < new Date().toLocaleDateString('en-CA') ? 'bg-[#ffe6df] text-[#c1452b]' : 'bg-[#fff0cc] text-[#8a6100]'}`}>{t.due < new Date().toLocaleDateString('en-CA') ? 'Overdue' : 'Today'}</span></Link></li>)}</ul> : <p className="mt-2 text-sm text-[#4c7a94]">Nothing due today.</p>}
        {d.tasks.suggested > 0 && <p className="mt-3 text-sm"><Link href="/voyage/tasks" className="font-bold underline">{d.tasks.suggested} suggested task{d.tasks.suggested === 1 ? '' : 's'}</Link> waiting for you to add or dismiss.</p>}</section>}
      {d.sync && !d.sync.ok && <p className="v-card p-3 text-sm text-[#c1452b]">Gmail check failed: {d.sync.error}</p>}
      <motion.section {...fadeUp} className="relative overflow-hidden rounded-[2rem] p-6 text-white shadow-xl sm:p-8" style={{ background: `linear-gradient(120deg, #0b3a5b, ${act.tone})` }}>
        <p className="text-xs font-extrabold uppercase tracking-widest text-white/70">Next best action</p><h2 className="mt-1 max-w-xl text-3xl leading-tight">{act.title}</h2><p className="mt-2 max-w-lg text-white/85">{act.text}</p>
        <Link href={act.href} className="v-btn mt-5 bg-white !text-[#0b3a5b] hover:!bg-[#eaf7fd]">{act.cta}<ArrowRight className="size-4" /></Link>
        <motion.span aria-hidden className="absolute -right-10 -top-10 size-48 rounded-full bg-white/10" animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 6, repeat: Infinity }} /></motion.section>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{stat('Approached', contacted, Mail, '#29b6f6', 0)}{stat('Replies', d.byStatus.Replied + d.byStatus.Interview + d.byStatus.Placed, MessageCircle, '#26c281', 1)}{stat('Follow-ups due', d.due.length, Flag, '#fb8c00', 2)}{stat('Interviews', d.byStatus.Interview, Award, '#ff6b4a', 3)}</div>
      <div className="v-card p-3 sm:p-5">{c.length ? <RouteMap companies={c} /> : <p className="p-8 text-center text-[#4c7a94]">No ports yet.</p>}<p className="mt-2 text-xs text-[#4c7a94]">Each dot is one of your {c.length} companies, coloured by its real status. The ship sits at the furthest stage you have actually reached.</p></div>
      {(d.review.length > 0 || d.due.length > 0 || d.drafts.length > 0) && <section className="v-card p-5"><h2 className="text-xl">Waiting for you</h2><ul className="mt-3 space-y-2 text-sm">
        {d.review.map((m: any) => <li key={'r' + m.id}><Link href={`/voyage/companies/${m.company_id}`} className="flex items-center justify-between gap-2 rounded-2xl bg-[#fff6e6] p-3 hover:bg-[#ffefd0]"><span><b>Check reply</b> · {m.subject || '(no subject)'} from {m.to_email}</span><ArrowRight className="size-4" /></Link></li>)}
        {d.due.map((f: any) => <li key={f.companyId + f.type}><Link href={`/voyage/companies/${f.companyId}?compose=${f.type}`} className="flex items-center justify-between gap-2 rounded-2xl bg-[#fff0e0] p-3 hover:bg-[#ffe6cc]"><span><b>{f.name}</b> · {f.label}{f.overdueDays > 0 ? ` · ${f.overdueDays} d overdue` : ''}</span><ArrowRight className="size-4" /></Link></li>)}
        {d.drafts.map((m: any) => <li key={'d' + m.id}><Link href={`/voyage/companies/${m.company_id}?compose=${m.type}`} className="flex items-center justify-between gap-2 rounded-2xl bg-[#eaf7fd] p-3 hover:bg-[#dcf0fa]"><span><b>{m.name}</b> · unsent {m.channel} draft, {ago(m.created_at)}</span><ArrowRight className="size-4" /></Link></li>)}</ul>
        <p className="mt-3 text-xs text-[#4c7a94]">Nothing is ever sent automatically. You review, edit and press Send yourself.</p></section>}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="v-card p-5"><h2 className="flex items-center gap-2 text-xl"><Trophy className="size-5 text-[#f5b800]" />Badges</h2><div className="mt-3 grid grid-cols-2 gap-2">{Object.entries(BADGES).map(([k, l]) => { const m = d.milestones.find((x: any) => x.key === k); return (
          <motion.div key={k} whileHover={m ? { scale: 1.04, rotate: -1 } : {}} className={`rounded-2xl p-3 text-center text-xs font-bold ${m ? 'bg-[#fff3c4] text-[#7a5a00]' : 'bg-[#eef6fa] text-[#8aa9b9]'}`}><Award className={`mx-auto mb-1 size-6 ${m ? 'text-[#f5b800]' : ''}`} />{l}<br /><span className="font-medium">{m ? new Date(m.achieved_at).toLocaleDateString('en-IN') : 'locked'}</span></motion.div>); })}</div></section>
        <section className="v-card p-5"><h2 className="text-xl">Captain&apos;s Log</h2>{d.log.length ? <ul className="mt-3 space-y-2 text-sm">{d.log.slice(0, 8).map((l: any, i: number) => <motion.li key={l.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="flex gap-3"><span className="w-16 shrink-0 text-xs text-[#4c7a94]">{ago(l.at)}</span>{l.company_id ? <Link className="hover:underline" href={`/voyage/companies/${l.company_id}`}>{l.text}</Link> : <span>{l.text}</span>}</motion.li>)}</ul> : <p className="mt-2 text-sm text-[#4c7a94]">The log fills as real things happen.</p>}</section></div>
      <Link href="/voyage/companies?find=1" className="v-btn ghost"><Search className="size-4" />Find more companies</Link>
    </div>
  );
}
