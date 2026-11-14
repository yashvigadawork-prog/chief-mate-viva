'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Anchor, ArrowLeft, BookOpen, Compass, FileText, Flag, Home, Lock, Mail, Search, Settings, Ship, Users, Waves } from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV = [['/voyage', 'Voyage Home', Home], ['/voyage/companies', 'Company Directory', Anchor], ['/voyage/find', 'Find More Companies', Search], ['/voyage/contacts', 'Contact Research', Users], ['/voyage/pipeline', 'Outreach Pipeline', Waves], ['/voyage/followups', 'Follow-ups', Flag], ['/voyage/log', "Captain's Log", BookOpen], ['/voyage/settings', 'Settings', Settings]] as const;

export function VoyageShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(); const r = useRouter(); const [s, setS] = useState<any>(null);
  useEffect(() => { fetch('/api/voyage/home?sync=0').then(x => x.ok ? x.json() : null).then(setS); }, [path]);
  const on = (h: string) => (h === '/voyage' ? path === '/voyage' : path.startsWith(h));
  const lock = async () => { await fetch('/api/voyage/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'lock' }) }); r.replace('/voyage/unlock'); };
  const Chip = ({ ok, children, href }: { ok: boolean; children: React.ReactNode; href: string }) => <Link href={href} className={cn('inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold', ok ? 'bg-[#d8f7ee] text-[#0a7f6c]' : 'bg-[#ffe6df] text-[#c1452b]')}>{children}</Link>;
  return (
    <div className="lg:grid lg:grid-cols-[17rem_1fr]">
      <aside className="hidden bg-[#0b3a5b] p-5 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <Link href="/voyage" className="flex items-center gap-3"><Ship className="bob size-9 text-[#5ee0d4]" /><span className="text-2xl font-extrabold tracking-tight">VOYAGE</span></Link>
        <p className="mt-1 text-xs text-[#9fd3e8]">Second Officer · Bulk carriers and container ships</p>
        <nav className="mt-6 flex flex-col gap-1" aria-label="VOYAGE">{NAV.map(([h, l, I]) => <Link key={h} href={h} aria-current={on(h) ? 'page' : undefined} className={cn('flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition-colors hover:bg-white/10', on(h) && 'bg-white/15')}><I className="size-5 text-[#5ee0d4]" />{l}</Link>)}</nav>
        <div className="mt-auto space-y-2 text-xs"><Chip ok={!!s?.cv} href="/voyage/settings"><FileText className="size-3" />{s?.cv ? `CV: ${s.cv.filename.slice(0, 18)}` : 'No CV uploaded'}</Chip><br /><Chip ok={!!s?.gmail?.connected} href="/voyage/settings"><Mail className="size-3" />{s?.gmail?.connected ? 'Gmail connected' : 'Gmail not connected'}</Chip>
          <Link href="/" className="mt-3 flex items-center gap-2 font-bold text-white hover:underline"><ArrowLeft className="size-4" />Back to Chief Mate viva</Link>
          <button onClick={lock} className="mt-2 flex items-center gap-2 text-[#9fd3e8] hover:text-white"><Lock className="size-3" />Lock VOYAGE</button></div>
      </aside>
      <div>
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-[#cfe8f3] bg-white/85 px-4 py-2 backdrop-blur lg:hidden"><span className="flex items-center gap-3 font-extrabold"><Link href="/" aria-label="Back to Chief Mate viva" className="rounded-full bg-[#eaf7fd] p-1.5"><ArrowLeft className="size-4" /></Link><Ship className="size-6 text-[#0fb5ae]" />VOYAGE</span><span className="flex gap-1"><Chip ok={!!s?.cv} href="/voyage/settings"><FileText className="size-3" />CV</Chip><Chip ok={!!s?.gmail?.connected} href="/voyage/settings"><Mail className="size-3" />Gmail</Chip></span></header>
        <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:pb-10 lg:pt-10">{children}</main>
        <nav aria-label="VOYAGE" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-[#cfe8f3] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">{[NAV[0], NAV[1], NAV[4], NAV[5], NAV[7]].map(([h, l, I]) => <Link key={h} href={h} aria-current={on(h) ? 'page' : undefined} className={cn('flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-[#4c7a94]', on(h) && 'text-[#ff6b4a]')}><I className="size-5" />{l.split(' ').slice(-1)[0]}</Link>)}</nav>
      </div>
    </div>
  );
}
