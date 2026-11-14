import { redirect } from 'next/navigation';
import { isOwner } from '@/lib/hl';
import { CandidateView } from '@/components/candidate-view';

export const dynamic = 'force-dynamic';
// The candidate screen is only for the account owner and only ever receives candidate-safe data.
export default async function Candidate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!(await isOwner())) redirect('/login');
  return <CandidateView id={id} />;
}
