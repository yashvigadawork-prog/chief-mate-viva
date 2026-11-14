import { redirect } from 'next/navigation';
import { q } from '@/lib/db';
import { roleFor } from '@/lib/hl';

export const dynamic = 'force-dynamic';

// Sends each person to the right screen for the viva's stage.
export default async function Router({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const role = await roleFor(id); if (!role) redirect('/login');
  const [h] = await q<any>(`SELECT phase FROM hl_sessions WHERE session_id=$1`, [id]); if (!h) redirect('/human');
  if (h.phase === 'prepare') redirect(`/human/${id}/prepare`);
  if (h.phase === 'done') redirect(`/human/${id}/report`);
  if (h.phase === 'review') redirect(`/human/${id}/review`);
  redirect(`/human/${id}/examiner`);
}
