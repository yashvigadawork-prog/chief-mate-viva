import { redirect } from 'next/navigation';
import { q } from '@/lib/db';
import { roleFor } from '@/lib/hl';
import { HumanReview } from '@/components/human-review';

export const dynamic = 'force-dynamic';
export default async function Review({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const role = await roleFor(id); if (!role) redirect('/login');
  const [h] = await q<any>(`SELECT phase FROM hl_sessions WHERE session_id=$1`, [id]); if (!h) redirect('/human');
  if (h.phase === 'done') redirect(`/human/${id}/report`);
  if (h.phase !== 'review') redirect(`/human/${id}`);
  return <HumanReview id={id} role={role} />;
}
