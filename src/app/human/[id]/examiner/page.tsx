import { redirect } from 'next/navigation';
import { q } from '@/lib/db';
import { roleFor } from '@/lib/hl';
import { ExaminerConsole } from '@/components/examiner-console';

export const dynamic = 'force-dynamic';
export default async function Examiner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const role = await roleFor(id); if (!role) redirect('/login');
  const [h] = await q<any>(`SELECT phase FROM hl_sessions WHERE session_id=$1`, [id]); if (!h) redirect('/human');
  if (h.phase === 'prepare') redirect(`/human/${id}/prepare`);
  if (h.phase === 'review') redirect(`/human/${id}/review`);
  if (h.phase === 'done') redirect(`/human/${id}/report`);
  return <ExaminerConsole id={id} role={role} />;
}
