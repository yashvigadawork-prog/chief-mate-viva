import Link from 'next/link';
import { Compass } from '@/components/maritime';
import { Nav } from '@/components/nav';

// Maritime shell: side rail on desktop, bottom tab bar on phones.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="chart-paper min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="hidden bg-sidebar text-sidebar-foreground lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:p-5">
        <Link href="/" className="flex items-center gap-3 text-white">
          <Compass className="size-9 text-sidebar-primary" spin />
          <span className="font-serif text-lg leading-tight">Chief Mate<br /><span className="text-sidebar-primary">Function 2 viva</span></span>
        </Link>
        <Nav variant="rail" />
        <p className="mt-auto text-xs text-sidebar-foreground/60">Practice only. Not a pass/fail verdict.</p>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:pb-10 lg:pt-10">{children}</main>
      <Nav variant="tabs" />
    </div>
  );
}
