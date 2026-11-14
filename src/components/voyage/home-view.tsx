'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Anchor, Award, Flag, Loader2, Mail, MessageCircle, RefreshCw, Ship, Trophy } from 'lucide-react';
import { ago, RANK, STATUS_COLOR, vget } from './api';

const BADGES: Record<string, string> = { first_contact: 'First contact made', ports_10: '10 ports visited', first_reply: 'First reply landed', first_interview: 'First interview secured', contacted_25: '25 companies contacted', first_placement: 'First placement achieved' };
const PATH = 'M40 300 C 200 70, 330 350, 500 190 S 800 30, 960 120';

function RouteMap({ companies }: { companies: any[] }) {
  const ref = useRef<SVGPathElement>(null); const [pts, setPts] = useState<{ x: number; y: number }[]>([]); const [ship, setShip] = useState({ x: 40, y: 300 });
  const sorted = [...companies].sort((a, b) => (RANK[a.status] - RANK[b.status]) || a.name.localeCompare(b.name));
  useEffect(() => { const p = ref.current; if (!p || !sorted.length) { setPts([]); return; } const L = p.getTotalLength(); const n = sorted.length;
    const arr = sorted.map((_, i) => { const t = (n === 1 ? 0.5 : 0.04 + (i / (n - 1)) * 0.92) * L; const q = p.getPointAtLength(t); return { x: q.x, y: q.y }; }); setPts(arr);
    let far = -1; sorted.forEach((c, i) => { if (c.status !== 'New' && c.status !== 'Declined') far = i; }); // ship = furthest real progress, never invented
    setShip(far < 0 ? { x: 40, y: 300 } : arr[far]); }, [companies.map(c => c.id + c.status).join('|')]); // eslint-disable-line
  const r = sorted.length > 40 ? 6 : sorted.length > 20 ? 8 : 10;
  return (
    <svg viewBox="0 0 1000 380" className="w-full" role="img" aria-label={`Route with ${companies.length} ports`}>
      <defs><linearGradient id="sea" x1="0" x2="1"><stop offset="0" stopColor="#bfeaf7" /><stop offset="1" stopColor="#ffe9cf" /></linearGradient></defs>
      <rect x="0" y="0" width="1000" height="380" rx="28" fill="url(#sea)" opacity=".55" />
      {[0, 1, 2].map(i => <path key={i} d={`M0 ${330 + i * 14} Q 60 ${318 + i * 14} 120 ${330 + i * 14} T 240 ${330 + i * 14} T 360 ${330 + i * 14} T 480 ${330 + i * 14} T 600 ${330 + i * 14} T 720 ${330 + i * 14} T 840 ${330 + i * 14} T 960 ${330 + i * 14}`} fill="none" stroke="#0fb5ae" strokeOpacity={0.25 - i * 0.06} strokeWidth="2" />)}
      <path ref={ref} d={PATH} fill="none" stroke="#0b3a5b" strokeOpacity=".25" strokeWidth="4" strokeDasharray="2 12" strokeLinecap="round" />
      {pts.map((p, i) => { const c = sorted[i]; return (
        <Link key={c.id} href={`/voyage/companies/${c.id}`}><g className="cursor-pointer"><title>{`${c.name}: ${c.status}`}</title>
          <motion.circle initial={{ r: 0 }} animate={{ r }} transition={{ delay: i * 0.02 }} cx={p.x} cy={p.y} fill={STATUS_COLOR[c.status]} stroke="#fff" strokeWidth="3" />
          {c.status === 'Placed' && <circle cx={p.x} cy={p.y} r={r + 5} fill="none" stroke="#f5b800" strokeWidth="2" />}</g></Link>); })}
      <motion.g animate={{ x: ship.x, y: ship.y }} transition={{ type: 'spring', stiffness: 60, damping: 14 }}>
        <g className="bob" transform="translate(-18,-34)"><path d="M2 22 H34 L28 32 H8 Z" fill="#0b3a5b" /><rect x="14" y="8" width="10" height="14" fill="#fff" stroke="#0b3a5b" strokeWidth="2" /><rect x="17" y="2" width="4" height="6" fill="#ff6b4a" /></g></motion.g>
    </svg>
  );
}

export function HomeView() {
  const [d, setD] = useState<any>(null); const [busy, setBusy] = useState(false); const [newBadges, setNew] = useState<string[]>([]);
  const load = useCallback(async (sync = true) => { setBusy(true); const r = await vget(`home?sync=${sync ? 1 : 0}`); if (r.ok) { setD(r.j);
    const seen: string[] = JSON.parse(localStorage.getItem('voyage_seen') ?? '[]'); const keys = r.j.milestones.map((m: any) => m.key); setNew(keys.filter((k: string) => !seen.includes(k))); localStorage.setItem('voyage_seen', JSON.stringify(keys)); } setBusy(false); }, []);
  useEffect(() => { load(true); }, [load]);
  if (!d) return <p className="flex items-center gap-2 text-[#4c7a94]"><Loader2 className="size-4 animate-spin" />Checking the horizon…</p>;
  const c = d.companies; const contacted = c.filter((x: any) => x.status !== 'New').length; const stat = (l: string, v: number | string, I: any, tone: string) => <div className="v-card p-4"><I className="size-6" style={{ color: tone }} /><p className="mt-2 text-3xl font-extrabold">{v}</p><p className="text-xs font-bold text-[#4c7a94]">{l}</p></div>;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-bold text-[#0fb5ae]">Second Officer · bulk carriers and container ships</p><h1 className="text-4xl">Your voyage</h1></div>
        <button className="v-btn ghost" onClick={() => load(true)} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}Refresh replies and dates</button></div>
      {d.sync && !d.sync.ok && <p className="v-card p-3 text-sm text-[#c1452b]">Gmail check failed: {d.sync.error}</p>}
      {d.sync?.ok && (d.sync.replies > 0 || d.sync.needsReview > 0) && <p className="v-card p-3 text-sm font-semibold text-[#0a7f6c]">{d.sync.replies} new repl{d.sync.replies === 1 ? 'y' : 'ies'} matched{d.sync.needsReview ? `; ${d.sync.needsReview} need your review` : ''}.</p>}
      <div className="v-card p-3 sm:p-5">
        {c.length ? <RouteMap companies={c} /> : <p className="p-8 text-center text-[#4c7a94]">No ports yet. Add a company to start the route.</p>}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">{Object.entries(STATUS_COLOR).map(([s, col]) => <span key={s} className="flex items-center gap-1"><i className="inline-block size-3 rounded-full" style={{ background: col }} />{s} ({d.byStatus[s] ?? 0})</span>)}</div>
        <p className="mt-2 text-xs text-[#4c7a94]">Each dot is a company, coloured by its real pipeline status. The ship sits at the furthest stage you have actually reached.</p></div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {stat('Ports (companies)', c.length, Anchor, '#0fb5ae')}{stat('Approached', contacted, Mail, '#29b6f6')}{stat('Replies', d.byStatus.Replied + d.byStatus.Interview + d.byStatus.Placed, MessageCircle, '#26c281')}{stat('Follow-ups due', d.due.length, Flag, '#fb8c00')}{stat('Interviews', d.byStatus.Interview, Ship, '#ff6b4a')}</div>
      {d.review.length > 0 && <section className="v-card border-[#ffb300] p-5"><h2 className="text-xl">Replies to check</h2><p className="text-sm text-[#4c7a94]">These emails could not be matched with confidence (or look automatic). Open the company to decide.</p><ul className="mt-2 space-y-1 text-sm">{d.review.map((m: any) => <li key={m.id}><Link className="font-semibold underline" href={`/voyage/companies/${m.company_id}`}>{m.subject || '(no subject)'}</Link> from {m.to_email}</li>)}</ul></section>}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="v-card p-5"><h2 className="flex items-center gap-2 text-xl"><Flag className="size-5 text-[#fb8c00]" />Follow-ups ready</h2>
          {d.due.length ? <ul className="mt-3 space-y-2">{d.due.slice(0, 6).map((f: any) => <li key={f.companyId + f.type} className="flex items-center justify-between gap-2 rounded-2xl bg-[#fff6e6] p-3 text-sm"><span><b>{f.name}</b><br />{f.label}{f.overdueDays > 0 ? ` · ${f.overdueDays} d overdue` : ''}</span><Link href={`/voyage/followups`} className="v-btn coral">Prepare</Link></li>)}</ul> : <p className="mt-2 text-sm text-[#4c7a94]">Nothing is due. Nothing is ever sent automatically.</p>}</section>
        <section className="v-card p-5"><h2 className="flex items-center gap-2 text-xl"><Trophy className="size-5 text-[#f5b800]" />Badges</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">{Object.entries(BADGES).map(([k, l]) => { const m = d.milestones.find((x: any) => x.key === k); return (
            <motion.div key={k} initial={newBadges.includes(k) ? { scale: 0.6, rotate: -8 } : false} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 12 }} className={`rounded-2xl p-3 text-center text-xs font-bold ${m ? 'bg-[#fff3c4] text-[#7a5a00]' : 'bg-[#eef6fa] text-[#8aa9b9]'}`}>
              <Award className={`mx-auto mb-1 size-6 ${m ? 'text-[#f5b800]' : ''}`} />{l}<br /><span className="font-medium">{m ? new Date(m.achieved_at).toLocaleDateString('en-IN') : 'locked'}</span></motion.div>); })}</div></section></div>
      <section className="v-card p-5"><div className="flex items-center justify-between"><h2 className="text-xl">Captain&apos;s Log</h2><Link href="/voyage/log" className="text-sm font-bold underline">All entries</Link></div>
        {d.log.length ? <ul className="mt-3 space-y-2 text-sm">{d.log.slice(0, 6).map((l: any) => <li key={l.id} className="flex gap-3"><span className="w-20 shrink-0 text-xs text-[#4c7a94]">{ago(l.at)}</span><span>{l.text}</span></li>)}</ul> : <p className="mt-2 text-sm text-[#4c7a94]">The log fills as real things happen.</p>}</section>
    </div>
  );
}
