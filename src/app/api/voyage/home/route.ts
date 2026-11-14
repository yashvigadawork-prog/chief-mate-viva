import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { checkMilestones, gate, STATUSES } from '@/lib/voyage/core';
import { followupCheck } from '@/lib/voyage/followups';
import { status as gmailStatus, syncReplies } from '@/lib/voyage/gmail';

export const maxDuration = 90;
// Runs when VOYAGE opens and on manual refresh: pulls new Gmail replies, moves statuses by the cadence, lists what is due. Sends nothing.
export async function GET(req: Request) {
  const g = await gate(); if (g) return g; const refresh = new URL(req.url).searchParams.get('sync') !== '0';
  const gs = await gmailStatus(); const sync = refresh && gs.connected ? await syncReplies() : null;
  const due = await followupCheck(); await checkMilestones();
  const companies = await q<any>(`SELECT id, name, status, tier, deprioritised, warm, stopped, pref_status FROM voyage_companies ORDER BY id`);
  const byStatus = Object.fromEntries(STATUSES.map(s => [s, companies.filter((c: any) => c.status === s).length]));
  const [cv] = await q<any>(`SELECT filename, version, uploaded_at FROM voyage_cv WHERE is_current ORDER BY id DESC LIMIT 1`);
  const [{ sent24 }] = await q<any>(`SELECT count(*)::int AS sent24 FROM voyage_messages WHERE channel='email' AND direction='out' AND status='sent' AND sent_at > now()-interval '24 hours'`);
  const review = await q(`SELECT id, company_id, subject, final_body, to_email, sent_at FROM voyage_messages WHERE status='needs_review' ORDER BY id DESC LIMIT 10`);
  return NextResponse.json({ companies, byStatus, due, cv: cv ?? null, gmail: await gmailStatus(), sync, sent24, review,
    log: await q(`SELECT l.id, l.at, l.kind, l.text, l.company_id FROM voyage_log l ORDER BY l.id DESC LIMIT 60`), milestones: await q(`SELECT key, achieved_at, trigger_ref FROM voyage_milestones ORDER BY achieved_at`),
    candidates: (await q<any>(`SELECT count(*)::int n FROM voyage_candidates WHERE status='new'`))[0].n });
}
