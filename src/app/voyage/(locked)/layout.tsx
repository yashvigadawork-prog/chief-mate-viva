import { redirect } from 'next/navigation';
import { voyageOk } from '@/lib/voyage/core';
import { VoyageShell } from '@/components/voyage/shell';

export const dynamic = 'force-dynamic';
// Second password gate: every VOYAGE page needs it, on top of the app login.
export default async function Locked({ children }: { children: React.ReactNode }) {
  if (!(await voyageOk())) redirect('/voyage/unlock');
  return <VoyageShell>{children}</VoyageShell>;
}
