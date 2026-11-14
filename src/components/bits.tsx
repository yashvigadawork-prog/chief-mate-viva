'use client';
import { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView } from 'framer-motion';
import { cn } from '@/lib/utils';

// Number that counts up from 0 when it scrolls into view.
export function CountUp({ value, decimals = 1, className }: { value: number | null; decimals?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null); const inView = useInView(ref, { once: true });
  const [n, setN] = useState(0);
  useEffect(() => { if (!inView || value == null) return; const c = animate(0, value, { duration: 0.9, ease: 'easeOut', onUpdate: setN }); return () => c.stop(); }, [inView, value]);
  return <span ref={ref} className={cn('tnum', className)}>{value == null ? '–' : n.toFixed(decimals)}</span>;
}

export const STATUS_STYLE: Record<string, string> = {
  Weak: 'bg-[#f6e3e3] text-st-weak border-[#e3b9b9]',
  Improving: 'bg-[#f6ecd6] text-st-improving border-[#e4d09b]',
  Strong: 'bg-[#dcefe5] text-st-strong border-[#a9d3bd]',
  'Not yet tested': 'bg-[#e7edf4] text-st-none border-[#c9d5e2]',
};

// Shows the old status first and fades to the new one, so a change is noticed.
export function StatusBadge({ status, from, className }: { status: string; from?: string; className?: string }) {
  const [shown, setShown] = useState(from ?? status);
  useEffect(() => { if (from && from !== status) { const t = setTimeout(() => setShown(status), 500); return () => clearTimeout(t); } }, [from, status]);
  return <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors duration-700', STATUS_STYLE[shown], className)}>{shown}</span>;
}

export function ScoreBar({ score }: { score: number | null }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={score == null ? 'Not scored' : `${score} out of 5`}>
      <motion.div className="h-full rounded-full bg-deep" initial={{ width: 0 }} whileInView={{ width: `${((score ?? 0) / 5) * 100}%` }} viewport={{ once: true }} transition={{ duration: 0.8, ease: 'easeOut' }} />
    </div>
  );
}

export function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return <motion.div className={className} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.4, delay, ease: 'easeOut' }}>{children}</motion.div>;
}
