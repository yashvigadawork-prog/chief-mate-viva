import Link from 'next/link';
import { Compass } from '@/components/maritime';
import { isOwner } from '@/lib/hl';

// Shared shell for every human-led page. No navigation, so a guest examiner never sees links to the owner's other data.
export default async function HumanLayout({ children }: { children: React.ReactNode }) {
  const owner = await isOwner(); // a guest examiner never gets a link to the rest of the app
  return (
    <div className="chart-paper min-h-screen">
      <header className="bg-navy px-4 py-3 text-sidebar-foreground"><div className="mx-auto flex max-w-6xl items-center gap-3"><Compass className="size-7 text-sidebar-primary" /><span className="font-serif text-lg text-white">Chief Mate F2 · Human-led viva</span>{owner && <Link href="/human" className="ml-auto text-sm font-semibold text-sidebar-primary underline underline-offset-4">Back to the app</Link>}</div></header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
