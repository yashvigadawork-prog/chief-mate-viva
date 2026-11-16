import { redirect } from 'next/navigation';
import { q } from '@/lib/db';
import { ExamRoom } from '@/components/exam-room';

export const dynamic = 'force-dynamic';

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [s] = await q<any>(`SELECT status, ended_at, display_mode, duration_min FROM sessions WHERE id=$1`, [id]);
  if (!s) redirect('/');
  if (s.status !== 'in_progress' || s.ended_at) redirect(`/report/${id}`);
  const [{ n }] = await q<any>(`SELECT count(*)::int AS n FROM turns WHERE session_id=$1`, [id]);
  return <ExamRoom id={id} mode={s.display_mode} durationMin={s.duration_min} savedLines={n} />;
}
