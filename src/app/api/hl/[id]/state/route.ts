import { NextResponse } from 'next/server';
import { need, roleFor } from '@/lib/hl';
import { buildState } from '@/lib/hl-state';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const u = new URL(req.url);
  const view = u.searchParams.get('view') === 'candidate' ? 'candidate' : 'examiner';
  // The candidate view is the owner's own account only; a guest examiner can never call it, and it never contains private material.
  const a = await need(id, view === 'candidate' ? 'owner' : 'examiner'); if ('deny' in a) return a.deny;
  return NextResponse.json(await buildState(id, view, u.searchParams.get('covered') === '1'));
}
