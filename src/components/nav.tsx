'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Anchor, BarChart3, ClipboardList, Compass as CompassIcon, Ship, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

const ITEMS = [
  { href: '/', label: 'Begin', icon: CompassIcon },
  { href: '/human', label: 'Human viva', icon: Users },
  { href: '/dashboard', label: 'Progress', icon: BarChart3 },
  { href: '/sessions', label: 'Sessions', icon: ClipboardList },
  { href: '/coverage', label: 'Coverage', icon: Anchor },
  { href: '/voyage', label: 'VOYAGE', icon: Ship },
];

export function Nav({ variant }: { variant: 'rail' | 'tabs' }) {
  const path = usePathname();
  const active = (h: string) => (h === '/' ? path === '/' : path.startsWith(h) || (h === '/sessions' && path.startsWith('/report')));
  if (variant === 'rail')
    return (
      <nav className="mt-10 flex flex-col gap-1" aria-label="Main">
        {ITEMS.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
            className={cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors hover:bg-sidebar-accent hover:text-white', active(href) && 'bg-sidebar-accent text-white')}>
            <Icon className="size-5 text-sidebar-primary" />{label}
          </Link>
        ))}
      </nav>
    );
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)] lg:hidden">
      {ITEMS.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
          className={cn('flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-sidebar-foreground/70', active(href) && 'text-white')}>
          <Icon className={cn('size-5', active(href) && 'text-sidebar-primary')} />{label}
        </Link>
      ))}
    </nav>
  );
}
