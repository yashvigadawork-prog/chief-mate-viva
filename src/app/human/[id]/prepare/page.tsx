import { redirect } from 'next/navigation';
import { q } from '@/lib/db';
import { roleFor } from '@/lib/hl';
import { HumanPrepare } from '@/components/human-prepare';

export const dynamic = 'force-dynamic';

export default async function Prepare({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const role = await roleFor(id); if (!role) redirect('/login');
  const [h] = await q<any>(`SELECT * FROM hl_sessions WHERE session_id=$1`, [id]); if (!h) redirect('/human');
  if (h.phase !== 'prepare') redirect(`/human/${id}`);
  return <HumanPrepare id={id} role={role} arrangement={h.arrangement} />;
}
