import { q } from '../db';
import { setStatus } from './core';

const DAY = 86400_000;
// A logged call (not a wrong number) counts as the first approach, so call-only companies get the same Day 7 / Day 21 reminders.
// Runs whenever VOYAGE opens or Warren presses refresh. It only moves statuses and lists what is due; it NEVER sends anything.
export async function followupCheck(now = new Date()) {
  const rows = await q<any>(`SELECT c.id, c.name, c.status, c.stopped,
    (SELECT min(sent_at) FROM voyage_messages m WHERE m.company_id=c.id AND m.direction='out' AND m.status='sent' AND (m.type='initial' OR (m.channel='phone' AND m.outcome IS DISTINCT FROM 'wrong_number'))) AS first_at,
    (SELECT max(sent_at) FROM voyage_messages m WHERE m.company_id=c.id AND m.direction='out' AND m.status='sent') AS last_out,
    EXISTS (SELECT 1 FROM voyage_messages m WHERE m.company_id=c.id AND m.type='followup1' AND m.status='sent') AS f1,
    EXISTS (SELECT 1 FROM voyage_messages m WHERE m.company_id=c.id AND m.type='followup2' AND m.status='sent') AS f2,
    EXISTS (SELECT 1 FROM voyage_messages m WHERE m.company_id=c.id AND m.direction='in' AND m.status='received') AS replied
    FROM voyage_companies c WHERE c.stopped=false AND c.status NOT IN ('Replied','Interview','Placed','Declined')`);
  const due: any[] = [];
  for (const c of rows) {
    if (!c.first_at || c.replied) continue; const days = (now.getTime() - new Date(c.first_at).getTime()) / DAY; const sinceOut = (now.getTime() - new Date(c.last_out).getTime()) / DAY;
    if (c.f2 && days > 21 && c.status !== 'Quarterly re-touch') await setStatus(c.id, 'Quarterly re-touch', 'auto', `More than 21 days with no reply after the second follow-up`);
    if (!c.f1 && days >= 7) due.push({ companyId: c.id, name: c.name, type: 'followup1', label: 'First follow-up (Day 7)', daysSince: Math.floor(days), overdueDays: Math.floor(days - 7) });
    else if (c.f1 && !c.f2 && days >= 21) due.push({ companyId: c.id, name: c.name, type: 'followup2', label: 'Second follow-up (Day 21)', daysSince: Math.floor(days), overdueDays: Math.floor(days - 21) });
    else if (c.f2 && sinceOut >= 90) due.push({ companyId: c.id, name: c.name, type: 'retouch', label: 'Quarterly availability reminder', daysSince: Math.floor(sinceOut), overdueDays: Math.floor(sinceOut - 90) });
  }
  return due.sort((a, b) => b.overdueDays - a.overdueDays);
}
