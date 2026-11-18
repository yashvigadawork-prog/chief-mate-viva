import { q } from '../db';
import { followupCheck } from './followups';

// "Today" is India's date: Warren works in IST, and the server clock is UTC.
export const TODAY = `(now() AT TIME ZONE 'Asia/Kolkata')::date`;
type Need = { key: string; title: string; kind: string; href: string; company_id?: number; person_id?: number; dueDays: number };
const CAP: Record<string, number> = { contact: 5, first: 5 }; // suggest at most this many of each; the rest still count as "needed" so approved ones tick themselves

// Everything the app thinks needs doing right now, from real records. Plain rules, no AI.
async function needed(due: Awaited<ReturnType<typeof followupCheck>>): Promise<Need[]> {
  const out: Need[] = due.map(f => ({ key: `fu:${f.companyId}:${f.type}`, title: `${f.label} for ${f.name}`, kind: 'follow-up', href: `/voyage/companies/${f.companyId}?compose=${f.type}`, company_id: f.companyId, dueDays: 0 }));
  for (const m of await q<any>(`SELECT id, company_id, to_email FROM voyage_messages WHERE status='needs_review'`)) out.push({ key: `review:${m.id}`, title: `Check the reply from ${m.to_email ?? 'a company'}`, kind: 'reply', href: `/voyage/companies/${m.company_id}`, company_id: m.company_id, dueDays: 0 });
  for (const c of await q<any>(`SELECT c.id, c.name FROM voyage_companies c WHERE c.status='New' AND NOT c.stopped AND NOT c.deprioritised AND NOT EXISTS (SELECT 1 FROM voyage_contacts k WHERE k.company_id=c.id AND (k.confirmed OR (k.purpose<>'not_recruitment' AND k.region<>'outside'))) ORDER BY COALESCE(c.tier,'9'), c.name`)) out.push({ key: `contact:${c.id}`, title: `Find a contact at ${c.name}`, kind: 'contact', href: `/voyage/companies/${c.id}#people`, company_id: c.id, dueDays: 3 });
  for (const c of await q<any>(`SELECT c.id, c.name FROM voyage_companies c WHERE c.status='New' AND NOT c.stopped AND EXISTS (SELECT 1 FROM voyage_contacts k WHERE k.company_id=c.id AND ((k.email IS NOT NULL AND k.email_status<>'guessed') OR (k.phone IS NOT NULL AND NOT k.phone_bad)) AND (k.confirmed OR (k.purpose<>'not_recruitment' AND k.region<>'outside'))) ORDER BY COALESCE(c.tier,'9'), c.deprioritised, c.name`)) out.push({ key: `first:${c.id}`, title: `Reach out to ${c.name}`, kind: 'first', href: `/voyage/companies/${c.id}#outreach`, company_id: c.id, dueDays: 2 });
  for (const p of await q<any>(`SELECT p.id, p.name, p.status, to_char(p.status_at,'YYYY-MM-DD') AS sd, to_char(p.last_contacted,'YYYY-MM-DD') AS ld, p.last_contacted < now() - interval '90 days' AS stale, c.name AS company, c.status AS cstatus FROM voyage_people p LEFT JOIN voyage_companies c ON c.id=p.company_id`)) {
    const href = `/voyage/network#p${p.id}`;
    if (p.status === 'lead') out.push({ key: `thank:${p.id}:${p.sd}`, title: `Thank ${p.name} for the lead and tell them how it went`, kind: 'network', href, person_id: p.id, dueDays: 2 });
    else if (p.status === 'new' && p.company && p.cstatus === 'New') out.push({ key: `intro:${p.id}`, title: `Ask ${p.name} for an intro at ${p.company}`, kind: 'network', href, person_id: p.id, dueDays: 3 });
    else if (p.status !== 'new' && p.stale) out.push({ key: `touch:${p.id}:${p.ld}`, title: `Check in with ${p.name}`, kind: 'network', href, person_id: p.id, dueDays: 0 });
  }
  return out;
}

// Adds new suggestions, drops suggestions that no longer apply, and ticks approved ones whose real work is now done. Dismissed and finished ones never come back (their key stays).
export async function syncTasks(due?: Awaited<ReturnType<typeof followupCheck>>) {
  const need = await needed(due ?? await followupCheck()); const keys = need.map(n => n.key); const seen: Record<string, number> = {};
  for (const n of need) { const k = n.key.split(':')[0]; if (CAP[k] && (seen[k] = (seen[k] ?? 0) + 1) > CAP[k]) continue;
    await q(`INSERT INTO voyage_tasks(title,due,kind,href,company_id,person_id,status,key) VALUES ($1, ${TODAY} + $2::int, $3, $4, $5, $6, 'suggested', $7) ON CONFLICT (key) DO NOTHING`, [n.title, n.dueDays, n.kind, n.href, n.company_id ?? null, n.person_id ?? null, n.key]); }
  await q(`DELETE FROM voyage_tasks WHERE status='suggested' AND key IS NOT NULL AND NOT (key = ANY($1))`, [keys]);
  await q(`UPDATE voyage_tasks SET status='done', done_at=now() WHERE status='todo' AND key IS NOT NULL AND NOT (key = ANY($1))`, [keys]);
}

export async function taskSummary() {
  const [n] = await q<any>(`SELECT count(*) FILTER (WHERE status='todo' AND due < ${TODAY})::int AS overdue, count(*) FILTER (WHERE status='todo' AND due = ${TODAY})::int AS today, count(*) FILTER (WHERE status='suggested')::int AS suggested FROM voyage_tasks`);
  const top = await q(`SELECT id, title, href, to_char(due,'YYYY-MM-DD') AS due FROM voyage_tasks WHERE status='todo' AND due IS NOT NULL AND due <= ${TODAY} ORDER BY due, id LIMIT 3`);
  return { ...n, top };
}
