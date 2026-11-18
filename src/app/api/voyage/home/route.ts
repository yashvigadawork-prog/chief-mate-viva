import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { checkMilestones, gate, STATUSES } from '@/lib/voyage/core';
import { followupCheck } from '@/lib/voyage/followups';
import { status as gmailStatus, syncReplies } from '@/lib/voyage/gmail';
import { syncTasks, taskSummary } from '@/lib/voyage/tasks';

export const maxDuration = 90;
// Runs when VOYAGE opens and on manual refresh: pulls new Gmail replies, moves statuses by the cadence, lists what is due. Sends nothing.
export async function GET(req: Request) {
  const g = await gate(); if (g) return g; const refresh = new URL(req.url).searchParams.get('sync') !== '0';
  const gs = await gmailStatus(); const sync = refresh && gs.connected ? await syncReplies() : null;
  const due = await followupCheck(); await checkMilestones(); await syncTasks(due);
  const companies = await q<any>(`SELECT id, name, status, tier, deprioritised, warm, stopped, pref_status FROM voyage_companies ORDER BY id`);
  const byStatus = Object.fromEntries(STATUSES.map(s => [s, companies.filter((c: any) => c.status === s).length]));
  const [cv] = await q<any>(`SELECT filename, version, uploaded_at FROM voyage_cv WHERE is_current ORDER BY id DESC LIMIT 1`);
  const [{ sent24 }] = await q<any>(`SELECT count(*)::int AS sent24 FROM voyage_messages WHERE channel='email' AND direction='out' AND status='sent' AND sent_at > now()-interval '24 hours'`);
  const drafts = await q(`SELECT m.id, m.company_id, c.name, m.type, m.channel, m.created_at FROM voyage_messages m JOIN voyage_companies c ON c.id=m.company_id WHERE m.status='draft' AND m.created_at > now()-interval '30 days' ORDER BY m.id DESC LIMIT 8`);
  const ready = await q(`SELECT c.id, c.name, c.tier FROM voyage_companies c WHERE c.status='New' AND NOT c.stopped AND EXISTS (SELECT 1 FROM voyage_contacts k WHERE k.company_id=c.id AND k.email IS NOT NULL AND k.email_status<>'guessed' AND (k.confirmed OR (k.purpose<>'not_recruitment' AND k.region<>'outside'))) ORDER BY COALESCE(c.tier,'9'), c.deprioritised, c.name LIMIT 5`);
  const needContacts = await q(`SELECT c.id, c.name, c.tier FROM voyage_companies c WHERE c.status='New' AND NOT c.stopped AND NOT c.deprioritised AND NOT EXISTS (SELECT 1 FROM voyage_contacts k WHERE k.company_id=c.id AND (k.confirmed OR (k.purpose<>'not_recruitment' AND k.region<>'outside'))) ORDER BY COALESCE(c.tier,'9'), c.name LIMIT 5`);
  const review = await q(`SELECT id, company_id, subject, final_body, to_email, sent_at FROM voyage_messages WHERE status='needs_review' ORDER BY id DESC LIMIT 10`);
  return NextResponse.json({ tasks: await taskSummary(), companies, byStatus, due, cv: cv ?? null, gmail: await gmailStatus(), sync, sent24, review, drafts, ready, needContacts,
    log: await q(`SELECT l.id, l.at, l.kind, l.text, l.company_id FROM voyage_log l ORDER BY l.id DESC LIMIT 60`), milestones: await q(`SELECT key, achieved_at, trigger_ref FROM voyage_milestones ORDER BY achieved_at`),
    candidates: (await q<any>(`SELECT count(*)::int n FROM voyage_candidates WHERE status='new'`))[0].n });
}
