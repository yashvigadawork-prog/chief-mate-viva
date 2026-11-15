'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { RANK, STATUS_COLOR } from './api';

const PATH = 'M40 300 C 200 70, 330 350, 500 190 S 800 30, 960 120';
// Each dot is a real company; the ship sits at the furthest stage actually reached. It glides from where it was last time you looked.
export function RouteMap({ companies }: { companies: any[] }) {
  const ref = useRef<SVGPathElement>(null); const [pts, setPts] = useState<{ x: number; y: number }[]>([]); const [ship, setShip] = useState<{ x: number; y: number }>(() => { try { return JSON.parse(localStorage.getItem('voyage_ship') ?? '') } catch { return { x: 40, y: 300 }; } });
  const sorted = [...companies].sort((a, b) => (RANK[a.status] - RANK[b.status]) || a.name.localeCompare(b.name));
  useEffect(() => { const p = ref.current; if (!p || !sorted.length) { setPts([]); return; } const L = p.getTotalLength(); const n = sorted.length;
    const arr = sorted.map((_, i) => { const q = p.getPointAtLength((n === 1 ? 0.5 : 0.04 + (i / (n - 1)) * 0.92) * L); return { x: q.x, y: q.y }; }); setPts(arr);
    let far = -1; sorted.forEach((c, i) => { if (c.status !== 'New' && c.status !== 'Declined') far = i; }); const to = far < 0 ? { x: 40, y: 300 } : arr[far];
    const t = setTimeout(() => { setShip(to); localStorage.setItem('voyage_ship', JSON.stringify(to)); }, 400); return () => clearTimeout(t); }, [companies.map(c => c.id + c.status).join('|')]); // eslint-disable-line
  const r = sorted.length > 40 ? 6 : sorted.length > 20 ? 8 : 10;
  return (
    <svg viewBox="0 0 1000 380" className="w-full" role="img" aria-label={`Route with ${companies.length} ports`}>
      <defs><linearGradient id="sea" x1="0" x2="1"><stop offset="0" stopColor="#bfeaf7" /><stop offset="1" stopColor="#ffe9cf" /></linearGradient></defs>
      <rect x="0" y="0" width="1000" height="380" rx="28" fill="url(#sea)" opacity=".55" />
      {[0, 1, 2].map(i => <motion.path key={i} animate={{ x: [0, -40, 0] }} transition={{ duration: 7 + i * 2, repeat: Infinity, ease: 'easeInOut' }} d={`M-40 ${330 + i * 14} Q 20 ${318 + i * 14} 80 ${330 + i * 14} T 200 ${330 + i * 14} T 320 ${330 + i * 14} T 440 ${330 + i * 14} T 560 ${330 + i * 14} T 680 ${330 + i * 14} T 800 ${330 + i * 14} T 920 ${330 + i * 14} T 1040 ${330 + i * 14}`} fill="none" stroke="#0fb5ae" strokeOpacity={0.25 - i * 0.06} strokeWidth="2" />)}
      <path ref={ref} d={PATH} fill="none" stroke="#0b3a5b" strokeOpacity=".25" strokeWidth="4" strokeDasharray="2 12" strokeLinecap="round" />
      {pts.map((p, i) => { const c = sorted[i]; return (
        <Link key={c.id} href={`/voyage/companies/${c.id}`}><g className="cursor-pointer"><title>{`${c.name}: ${c.status}`}</title>
          <motion.circle initial={{ r: 0 }} animate={{ r, fill: STATUS_COLOR[c.status] }} whileHover={{ r: r + 4 }} transition={{ delay: i * 0.02, type: 'spring', stiffness: 300 }} cx={p.x} cy={p.y} stroke="#fff" strokeWidth="3" />
          {c.status === 'Placed' && <circle cx={p.x} cy={p.y} r={r + 5} fill="none" stroke="#f5b800" strokeWidth="2" />}</g></Link>); })}
      <motion.g animate={{ x: ship.x, y: ship.y }} transition={{ type: 'spring', stiffness: 40, damping: 12 }}>
        <g className="bob" transform="translate(-18,-34)"><path d="M2 22 H34 L28 32 H8 Z" fill="#0b3a5b" /><rect x="14" y="8" width="10" height="14" fill="#fff" stroke="#0b3a5b" strokeWidth="2" /><rect x="17" y="2" width="4" height="6" fill="#ff6b4a" /></g></motion.g>
    </svg>
  );
}
