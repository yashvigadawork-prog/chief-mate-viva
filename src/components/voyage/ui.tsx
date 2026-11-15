'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Undo2 } from 'lucide-react';

// ---- toasts with Undo (replaces confirmation dialogs for reversible things) ----
type Toast = { id: number; text: string; undo?: () => void };
const Ctx = createContext<(text: string, undo?: () => void) => void>(() => {});
export const useToast = () => useContext(Ctx);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((text: string, undo?: () => void) => { const id = Date.now() + Math.random(); setList(l => [...l.slice(-2), { id, text, undo }]); setTimeout(() => setList(l => l.filter(t => t.id !== id)), 6500); }, []);
  return (
    <Ctx.Provider value={push}>{children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
        <AnimatePresence>{list.map(t => <motion.div key={t.id} layout initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }} transition={{ type: 'spring', stiffness: 380, damping: 26 }} className="pointer-events-auto flex items-center gap-3 rounded-full bg-[#0b3a5b] px-5 py-3 text-sm font-semibold text-white shadow-xl">
          {t.text}{t.undo && <button className="flex items-center gap-1 text-[#5ee0d4] underline underline-offset-4" onClick={() => { t.undo!(); setList(l => l.filter(x => x.id !== t.id)); }}><Undo2 className="size-4" />Undo</button>}</motion.div>)}</AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

// ---- shimmer placeholder instead of spinners ----
export const Skeleton = ({ className = '' }: { className?: string }) => <div className={`animate-pulse rounded-2xl bg-[#d9edf6] ${className}`} />;

// ---- small celebration, only fired for real events ----
export function Burst({ fire }: { fire: number }) {
  const reduce = useReducedMotion(); const [k, setK] = useState(0);
  useEffect(() => { if (fire > 0 && !reduce) { setK(fire); const t = setTimeout(() => setK(0), 1400); return () => clearTimeout(t); } }, [fire, reduce]);
  if (!k) return null;
  const cols = ['#ff6b4a', '#0fb5ae', '#f5b800', '#29b6f6', '#8e6bd9'];
  return <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center" aria-hidden>{Array.from({ length: 26 }).map((_, i) => { const a = (i / 26) * Math.PI * 2, d = 120 + (i % 5) * 38;
    return <motion.i key={k + '-' + i} className="absolute size-2.5 rounded-sm" style={{ background: cols[i % 5] }} initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 1 }} animate={{ x: Math.cos(a) * d, y: Math.sin(a) * d + 60, opacity: 0, rotate: 360, scale: 0.6 }} transition={{ duration: 1.1, ease: 'easeOut' }} />; })}</div>;
}
export const Empty = ({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) => <div className="v-card grid place-items-center p-10 text-center"><p className="text-xl font-extrabold">{title}</p><p className="mt-1 max-w-sm text-sm text-[#4c7a94]">{text}</p><div className="mt-4">{children}</div></div>;
export const fadeUp = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.35, ease: 'easeOut' as const } };
