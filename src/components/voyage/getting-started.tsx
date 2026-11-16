'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronRight, Circle } from 'lucide-react';
import { hrefFor, progress, visible, type Targets } from '@/lib/voyage/guide';
import { vget, vpost } from './api';

// Mini checklist. On Today it disappears once every required item is ticked; the Guide page can bring it back.
export function GettingStarted({ where }: { where: 'today' | 'guide' }) {
  const [g, setG] = useState<{ auto: Record<string, boolean>; manual: string[]; show: boolean; targets: Targets } | null>(null);
  const load = useCallback(async () => { const r = await vget('guide'); if (r.ok) setG(r.j); }, []); useEffect(() => { load(); }, [load]);
  if (!g) return null; const p = progress(g.auto, g.manual);
  const set = async (body: object) => { await vpost('guide', body); load(); };
  if (where === 'today' && !visible(p.allDone, g.show)) return null;
  return (
    <section aria-labelledby="gs-h" className="v-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="gs-h" className="text-xl">{p.allDone ? 'Setup complete' : 'Getting started'}</h2><span className="text-sm font-bold text-[#4c7a94]">{p.done} of {p.total} done</span></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#eaf7fd]" role="progressbar" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done}><div className="h-full rounded-full bg-[#0a7f6c] transition-all" style={{ width: `${(p.done / p.total) * 100}%` }} /></div>
      <ul className="mt-3 divide-y divide-[#e3f1f8]">{p.rows.map(r => (
        <li key={r.id} className="flex items-center gap-3 py-1">
          {r.auto
            ? <span aria-hidden className={`grid size-11 shrink-0 place-items-center ${r.done ? 'text-[#0a7f6c]' : 'text-[#9bb7c8]'}`}>{r.done ? <Check className="size-5" /> : <Circle className="size-5" />}</span>
            : <button type="button" role="checkbox" aria-checked={r.done} aria-label={`Mark "${r.label}" as ${r.done ? 'not done' : 'done'}`} onClick={() => set({ tick: r.id, on: !r.done })} className={`grid size-11 shrink-0 place-items-center ${r.done ? 'text-[#0a7f6c]' : 'text-[#4c7a94]'}`}>{r.done ? <Check className="size-5" /> : <Circle className="size-5" />}</button>}
          <Link href={hrefFor(r, g.targets)} className="group flex min-w-0 flex-1 items-center gap-2 py-2"><span className="min-w-0 flex-1"><span className={`block text-sm font-bold underline decoration-[#9bb7c8] underline-offset-2 group-hover:decoration-[#0b3a5b] ${r.done ? 'text-[#4c7a94]' : ''}`}>{r.label}{r.optional && <span className="ml-2 text-xs font-normal no-underline">optional</span>}</span><span className="block text-xs text-[#4c7a94]">{r.hint}</span></span><ChevronRight aria-hidden className="size-5 shrink-0 text-[#9bb7c8] group-hover:text-[#0b3a5b]" /></Link>
        </li>))}</ul>
      {p.allDone && where === 'guide' && <button className="v-btn ghost mt-3" onClick={() => set({ show: !g.show })}>{g.show ? 'Hide it from Today' : 'Show it on Today again'}</button>}
      {p.allDone && where === 'today' && <button className="v-btn ghost mt-3" onClick={() => set({ show: false })}>Hide this</button>}
    </section>
  );
}
