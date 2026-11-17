'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, MotionConfig } from 'framer-motion';
import { Anchor, ArrowLeft, BookOpen, CheckSquare, CircleHelp, FileText, Lock, Mail, Settings, Ship, Sun, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ToastProvider } from './ui';

// Areas split by WHEN you use them: Today (what needs me now), Tasks (my to-do list), Companies, Network (people I know), Setup (rarely changed). Guide is a header "?" button on a phone, a tab on a desktop.
const NAV = [['/voyage', 'Today', Sun, true], ['/voyage/tasks', 'Tasks', CheckSquare, true], ['/voyage/companies', 'Companies', Anchor, true], ['/voyage/network', 'Network', Users, true], ['/voyage/setup', 'Setup', Settings, true], ['/voyage/guide', 'Guide', BookOpen, false]] as const;

export function VoyageShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(); const r = useRouter(); const [s, setS] = useState<any>(null);
  useEffect(() => { fetch('/api/voyage/home?sync=0').then(x => x.ok ? x.json() : null).then(setS); }, [path]);
  const due = (s?.tasks?.overdue ?? 0) + (s?.tasks?.today ?? 0);
  const on = (h: string) => (h === '/voyage' ? path === '/voyage' : path.startsWith(h));
  const lock = async () => { await fetch('/api/voyage/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'lock' }) }); r.replace('/voyage/unlock'); };
  const Chip = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => <Link href="/voyage/setup" className={cn('inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold', ok ? 'bg-[#d8f7ee] text-[#0a7f6c]' : 'bg-[#ffe6df] text-[#c1452b]')}>{children}</Link>;
  return (
    <MotionConfig reducedMotion="user"><ToastProvider>
      <div className="lg:grid lg:grid-cols-[16rem_1fr]">
        <aside className="hidden bg-[#0b3a5b] p-5 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
          <Link href="/voyage" className="flex items-center gap-3"><Ship className="bob size-9 text-[#5ee0d4]" /><span className="text-2xl font-extrabold tracking-tight">VOYAGE</span></Link>
          <p className="mt-1 text-xs text-[#9fd3e8]">Second Officer · Bulk carriers and container ships</p>
          <nav className="mt-8 flex flex-col gap-1" aria-label="VOYAGE">{NAV.map(([h, l, I]) => <Link key={h} href={h} aria-current={on(h) ? 'page' : undefined} className="relative flex items-center gap-3 rounded-2xl px-3 py-3 text-sm font-bold transition-colors hover:bg-white/10">{on(h) && <motion.span layoutId="navpill" className="absolute inset-0 rounded-2xl bg-white/15" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}<I className="relative size-5 text-[#5ee0d4]" /><span className="relative">{l}</span>{h === '/voyage/tasks' && due > 0 && <span className="relative ml-auto rounded-full bg-[#ff6b4a] px-2 py-0.5 text-xs">{due}</span>}</Link>)}</nav>
          <div className="mt-auto space-y-2 text-xs"><Chip ok={!!s?.cv}><FileText className="size-3" />{s?.cv ? `CV: ${s.cv.filename.slice(0, 18)}` : 'No CV uploaded'}</Chip><br /><Chip ok={!!s?.gmail?.connected}><Mail className="size-3" />{s?.gmail?.connected ? 'Gmail connected' : 'Gmail not connected'}</Chip>
            <Link href="/" className="mt-3 flex items-center gap-2 font-bold text-white hover:underline"><ArrowLeft className="size-4" />Back to Chief Mate viva</Link>
            <button onClick={lock} className="mt-2 flex items-center gap-2 text-[#9fd3e8] hover:text-white"><Lock className="size-3" />Lock VOYAGE</button></div>
        </aside>
        <div>
          <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-[#cfe8f3] bg-white/85 px-4 py-2 backdrop-blur lg:hidden"><span className="flex items-center gap-3 font-extrabold"><Link href="/" aria-label="Back to Chief Mate viva" className="rounded-full bg-[#eaf7fd] p-1.5"><ArrowLeft className="size-4" /></Link><Ship className="size-6 text-[#0fb5ae]" />VOYAGE</span><span className="flex gap-1"><Chip ok={!!s?.cv}><FileText className="size-3" />CV</Chip><Chip ok={!!s?.gmail?.connected}><Mail className="size-3" />Gmail</Chip><Link href="/voyage/guide" aria-label="How to use VOYAGE" className="grid size-8 place-items-center rounded-full bg-[#eaf7fd] text-[#0b3a5b]"><CircleHelp className="size-4" /></Link></span></header>
          <main className="mx-auto max-w-5xl px-4 pb-32 pt-6 sm:px-6 lg:pb-12 lg:pt-10">{children}</main>
          <nav aria-label="VOYAGE" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#cfe8f3] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">{NAV.filter(n => n[3]).map(([h, l, I]) => <Link key={h} href={h} aria-current={on(h) ? 'page' : undefined} className={cn('relative flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-extrabold text-[#4c7a94]', on(h) && 'text-[#ff6b4a]')}>{on(h) && <motion.span layoutId="tabdot" className="absolute top-0 h-1 w-10 rounded-b-full bg-[#ff6b4a]" />}<I className="size-6" />{l}{h === '/voyage/tasks' && due > 0 && <span className="absolute right-3 top-1.5 grid min-w-5 place-items-center rounded-full bg-[#ff6b4a] px-1 text-[10px] text-white">{due}</span>}</Link>)}</nav>
        </div>
      </div>
    </ToastProvider></MotionConfig>
  );
}
