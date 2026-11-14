import { Compass } from '@/components/maritime';

// Shared shell for every human-led page. No navigation, so a guest examiner never sees links to the owner's other data.
export default function HumanLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="chart-paper min-h-screen">
      <header className="bg-navy px-4 py-3 text-sidebar-foreground"><div className="mx-auto flex max-w-6xl items-center gap-3"><Compass className="size-7 text-sidebar-primary" /><span className="font-serif text-lg text-white">Chief Mate F2 · Human-led viva</span></div></header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
