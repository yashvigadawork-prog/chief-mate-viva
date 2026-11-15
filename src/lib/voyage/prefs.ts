import { q } from '../db';

// Warren's job preferences, all optional: nothing is assumed. Company facts are also optional; missing facts mean "cannot currently be verified".
export type Prefs = { min_salary?: number; currency?: string; contract_months?: number; leave_ratio?: string; trading_area?: string; max_vessel_age?: number; avoid_companies?: string[]; avoid_flags?: string[]; avoid_locations?: string[]; other?: string };
export type Check = { requirement: string; result: 'meets' | 'fails' | 'unknown'; why: string };
const norm = (s: string) => s.toLowerCase().trim();

export function evaluate(p: Prefs, c: { name: string; fleet: any; research?: any }): { status: 'meets' | 'fails' | 'unknown'; checks: Check[] } {
  const f = c.fleet ?? {}; const checks: Check[] = [];
  if (p.avoid_companies?.length) { const hit = p.avoid_companies.find(a => norm(c.name).includes(norm(a)) || norm(a).includes(norm(c.name))); checks.push({ requirement: 'Companies to avoid', result: hit ? 'fails' : 'meets', why: hit ? `On your avoid list ("${hit}")` : 'Not on your avoid list' }); }
  if (p.min_salary != null) { const pay = f.pay_min; checks.push({ requirement: `Minimum salary ${p.min_salary} ${p.currency ?? ''}`.trim(), result: pay == null ? 'unknown' : (f.pay_currency && p.currency && norm(f.pay_currency) !== norm(p.currency)) ? 'unknown' : pay >= p.min_salary ? 'meets' : 'fails', why: pay == null ? 'No verified pay information for this company' : `Recorded pay ${pay} ${f.pay_currency ?? ''}` }); }
  if (p.max_vessel_age != null) checks.push({ requirement: `Vessel age up to ${p.max_vessel_age} years`, result: f.avg_age == null ? 'unknown' : f.avg_age <= p.max_vessel_age ? 'meets' : 'fails', why: f.avg_age == null ? 'Fleet age not established' : `Recorded average fleet age ${f.avg_age}` });
  if (p.contract_months != null) checks.push({ requirement: `Contract length ${p.contract_months} months`, result: f.contract_months == null ? 'unknown' : f.contract_months <= p.contract_months ? 'meets' : 'fails', why: f.contract_months == null ? 'Contract length not established' : `Recorded contract ${f.contract_months} months` });
  if (p.leave_ratio) checks.push({ requirement: `Leave ratio ${p.leave_ratio}`, result: f.leave_ratio == null ? 'unknown' : norm(f.leave_ratio) === norm(p.leave_ratio) ? 'meets' : 'fails', why: f.leave_ratio == null ? 'Leave ratio not established' : `Recorded ${f.leave_ratio}` });
  if (p.trading_area) checks.push({ requirement: `Trading area: ${p.trading_area}`, result: !f.trading_areas?.length ? 'unknown' : f.trading_areas.some((a: string) => norm(a).includes(norm(p.trading_area!)) || norm(p.trading_area!).includes(norm(a))) ? 'meets' : 'fails', why: !f.trading_areas?.length ? 'Trading area not established' : `Recorded: ${f.trading_areas.join(', ')}` });
  if (p.avoid_flags?.length) { const flags: string[] | undefined = f.flags; const hit = flags?.find(x => p.avoid_flags!.some(a => norm(x) === norm(a))); checks.push({ requirement: `Avoid flags: ${p.avoid_flags.join(', ')}`, result: !flags?.length ? 'unknown' : hit ? 'fails' : 'meets', why: !flags?.length ? 'Flag states not established' : hit ? `Fleet includes ${hit}` : 'No avoided flag recorded' }); }
  if (p.avoid_locations?.length) { const areas: string[] = f.trading_areas ?? []; const has = (t: string, a: string) => norm(t).includes(norm(a)) || norm(a).includes(norm(t));
    const hit = p.avoid_locations.find(a => areas.some(t => has(t, a)));
    // A source that merely mentions the place also counts: a wrongly flagged company can be overridden, a missed one cannot be undone.
    const claims: string[] = ['pay', 'safety', 'stability', 'welfare'].flatMap(k => (c.research?.criteria?.[k]?.findings ?? []).map((x: any) => String(x.claim ?? '')));
    const said = p.avoid_locations.find(a => claims.some(t => norm(t).includes(norm(a))));
    checks.push({ requirement: `Locations to avoid: ${p.avoid_locations.join(', ')}`, result: hit || said ? 'fails' : areas.length ? 'meets' : 'unknown', why: hit ? `Recorded trading area includes ${hit}` : said ? `A researched source mentions "${said}". Check it, or override.` : areas.length ? `Recorded trading areas: ${areas.join(', ')}` : 'Trading areas not established, so this cannot be checked yet' }); }
  const status = !checks.length ? 'unknown' : checks.some(x => x.result === 'fails') ? 'fails' : checks.every(x => x.result === 'meets') ? 'meets' : 'unknown';
  return { status, checks: checks.length ? checks : [{ requirement: 'No preferences set', result: 'unknown', why: 'Set your preferences in Settings to evaluate companies' }] };
}

// Re-evaluates EVERY company (not only new ones). Nothing is deleted; mismatches are flagged and can be overridden by hand.
export async function reevaluateAll(prefs: Prefs) {
  const cs = await q<any>(`SELECT id, name, fleet, research, pref_status FROM voyage_companies`); const changes: any[] = []; const count = { meets: 0, fails: 0, unknown: 0 };
  for (const c of cs) { const r = evaluate(prefs, c); count[r.status]++;
    if (r.status !== c.pref_status) changes.push({ company: c.name, from: c.pref_status, to: r.status, reasons: r.checks.filter(x => x.result !== 'meets').map(x => `${x.requirement}: ${x.why}`) });
    await q(`UPDATE voyage_companies SET pref_status=$2, pref_detail=$3 WHERE id=$1`, [c.id, r.status, JSON.stringify(r.checks)]); }
  return { count, changes, total: cs.length };
}
