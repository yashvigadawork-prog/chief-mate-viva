import { q } from '../db';
import { withKeys, TEXT_MODEL } from '../keys';
import { host, runQueries } from './research';
import { logEvent } from './core';

const month = () => new Date().toISOString().slice(0, 7);
const PLAN_APOLLO = 75; // Warren's planning figure. NOT confirmed by Apollo for this account.
const T = () => AbortSignal.timeout(15000);

// ---------- usage tracking, per provider ----------
export async function addUsage(provider: 'apollo' | 'hunter', companyId: number | null, action: string, credits: number, ok = true, note?: string) {
  await q(`INSERT INTO voyage_usage_log(provider,company_id,action,credits,ok,note) VALUES ($1,$2,$3,$4,$5,$6)`, [provider, companyId, action, credits, ok, note ?? null]);
}
export async function usage() {
  const p = month(); const out: any = {};
  for (const prov of ['apollo', 'hunter'] as const) {
    const [l] = await q<any>(`SELECT COALESCE(sum(credits) FILTER (WHERE ok),0)::float AS used FROM voyage_usage_log WHERE provider=$1 AND to_char(at,'YYYY-MM')=$2`, [prov, p]);
    const [u] = await q<any>(`SELECT * FROM voyage_usage WHERE provider=$1 AND period=$2`, [prov, p]);
    const configured = !!(prov === 'apollo' ? process.env.APOLLO_API_KEY : process.env.HUNTER_API_KEY);
    out[prov] = u?.source === 'provider' ? { configured, source: 'provider', used: Number(u.used), allowance: Number(u.allowance), remaining: Number(u.remaining), resetAt: u.reset_at, checkedAt: u.updated_at }
      : { configured, source: 'estimate', used: l.used, allowance: prov === 'apollo' ? PLAN_APOLLO : null, remaining: prov === 'apollo' ? Math.max(0, PLAN_APOLLO - l.used) : null, resetAt: null, note: prov === 'apollo' ? 'Allowance is your planning figure, not confirmed by Apollo. Used is counted by this app.' : 'Press "Check Hunter balance" to read the real balance.' };
  }
  return out;
}
export async function exhausted(provider: 'apollo' | 'hunter') { const u = (await usage())[provider]; return u.remaining != null && u.remaining <= 0; }

// ---------- Hunter: real balance from the account endpoint ----------
export async function hunterBalance() {
  const k = process.env.HUNTER_API_KEY; if (!k) return { ok: false as const, error: 'No Hunter key is set.' };
  const r = await fetch(`https://api.hunter.io/v2/account?api_key=${k}`, { signal: T() }); const j: any = await r.json().catch(() => ({})); if (!r.ok) return { ok: false as const, error: j?.errors?.[0]?.details ?? `Hunter returned ${r.status}` };
  const c = j.data?.requests?.credits ?? j.data?.requests?.searches; const used = Number(c?.used ?? 0), avail = Number(c?.available ?? 0);
  await q(`INSERT INTO voyage_usage(provider,period,used,allowance,remaining,source,reset_at) VALUES ('hunter',$1,$2,$3,$4,'provider',$5) ON CONFLICT (provider,period) DO UPDATE SET used=$2, allowance=$3, remaining=$4, source='provider', reset_at=$5, updated_at=now()`, [month(), used, avail, Math.max(0, avail - used), j.data?.reset_date ?? null]);
  return { ok: true as const, used, available: avail, resetDate: j.data?.reset_date ?? null, plan: j.data?.plan_name };
}
const addContact = async (companyId: number, c: { name?: string; position?: string; email?: string | null; status: string; source: string; emailSource?: string; linkedin?: string; notes?: string }) => {
  const dup = c.email ? await q(`SELECT 1 FROM voyage_contacts WHERE company_id=$1 AND lower(email)=lower($2)`, [companyId, c.email]) : await q(`SELECT 1 FROM voyage_contacts WHERE company_id=$1 AND lower(name)=lower($2)`, [companyId, c.name ?? '']);
  if (dup.length) return false;
  await q(`INSERT INTO voyage_contacts(company_id,name,position,email,email_status,email_source,linkedin_url,source,notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [companyId, c.name ?? null, c.position ?? null, c.email ?? null, c.email ? c.status : 'none', c.emailSource ?? null, c.linkedin ?? null, c.source, c.notes ?? null]); return true;
};
export async function hunterSearch(companyId: number) {
  const k = process.env.HUNTER_API_KEY; if (!k) return { ok: false as const, error: 'No Hunter key is set (HUNTER_API_KEY).' };
  if (await exhausted('hunter')) return { ok: false as const, error: 'Hunter credits for this month are used up. Use LinkedIn, the company website or manual research.' };
  const [c] = await q<any>(`SELECT name, website FROM voyage_companies WHERE id=$1`, [companyId]); const d = host(c.website); if (!d) return { ok: false as const, error: 'This company has no website recorded yet. Research it or add the website first.' };
  const r = await fetch(`https://api.hunter.io/v2/domain-search?domain=${d}&limit=10&department=hr&api_key=${k}`, { signal: T() }); const j: any = await r.json().catch(() => ({}));
  if (!r.ok) { await addUsage('hunter', companyId, 'domain-search', 0, false, `HTTP ${r.status}`); return { ok: false as const, error: j?.errors?.[0]?.details ?? `Hunter returned ${r.status}` }; }
  await addUsage('hunter', companyId, 'domain-search', 1); let added = 0;
  for (const e of j.data?.emails ?? []) if (await addContact(companyId, { name: [e.first_name, e.last_name].filter(Boolean).join(' ') || undefined, position: e.position ?? undefined, email: e.value, status: e.verification?.status === 'valid' ? 'verified' : 'reported', source: 'Hunter', emailSource: `hunter:${e.verification?.status ?? 'unchecked'} (confidence ${e.confidence ?? '?'})`, linkedin: e.linkedin ?? undefined })) added++;
  await hunterBalance().catch(() => {}); await logEvent('contact', `${added} contact${added === 1 ? '' : 's'} charted at ${c.name} via Hunter.`, companyId); return { ok: true as const, added, found: (j.data?.emails ?? []).length };
}
export async function hunterVerify(contactId: number) {
  const k = process.env.HUNTER_API_KEY; if (!k) return { ok: false as const, error: 'No Hunter key is set.' }; if (await exhausted('hunter')) return { ok: false as const, error: 'Hunter credits for this month are used up.' };
  const [c] = await q<any>(`SELECT * FROM voyage_contacts WHERE id=$1`, [contactId]); if (!c?.email) return { ok: false as const, error: 'No email to verify.' };
  const r = await fetch(`https://api.hunter.io/v2/email-verifier?email=${encodeURIComponent(c.email)}&api_key=${k}`, { signal: T() }); const j: any = await r.json().catch(() => ({})); if (!r.ok) return { ok: false as const, error: j?.errors?.[0]?.details ?? `Hunter returned ${r.status} (the verifier may not be on your plan)` };
  await addUsage('hunter', c.company_id, 'email-verifier', 0.5); const st = j.data?.status; await q(`UPDATE voyage_contacts SET email_status=$2, email_source=$3 WHERE id=$1`, [contactId, st === 'valid' ? 'verified' : 'unverified', `hunter verifier: ${st}`]); return { ok: true as const, status: st };
}

// ---------- Apollo ----------
const apolloHeaders = () => ({ 'content-type': 'application/json', 'X-Api-Key': process.env.APOLLO_API_KEY ?? '', 'Cache-Control': 'no-cache' });
export async function apolloSearch(companyId: number) {
  if (!process.env.APOLLO_API_KEY) return { ok: false as const, error: 'No Apollo key is set (APOLLO_API_KEY).' };
  if (await exhausted('apollo')) return { ok: false as const, error: 'Apollo credits for this month are used up (by this app\'s own count). Use LinkedIn, the company website or manual research.' };
  const [c] = await q<any>(`SELECT name, website FROM voyage_companies WHERE id=$1`, [companyId]); const d = host(c.website);
  const body: any = { person_titles: ['crewing manager', 'crew manager', 'recruitment manager', 'manning manager', 'marine personnel manager', 'fleet personnel manager', 'head of crewing', 'crewing superintendent'], per_page: 10, page: 1 };
  if (d) body.q_organization_domains_list = [d]; else body.q_keywords = c.name;
  const r = await fetch('https://api.apollo.io/api/v1/mixed_people/api_search', { method: 'POST', headers: apolloHeaders(), body: JSON.stringify(body), signal: T() }); const j: any = await r.json().catch(() => ({}));
  if (!r.ok) { await addUsage('apollo', companyId, 'people-search', 0, false, `HTTP ${r.status}`); return { ok: false as const, error: r.status === 403 || r.status === 401 || r.status === 422 ? `Apollo refused the request (${r.status}): ${j?.error ?? j?.message ?? 'the API may not be included in your plan'}. Nothing was charged. Use LinkedIn or the website instead.` : `Apollo returned ${r.status}` }; }
  let added = 0; for (const p of j.people ?? []) if (await addContact(companyId, { name: [p.first_name, p.last_name ?? p.last_name_obfuscated].filter(Boolean).join(' '), position: p.title, email: null, status: 'none', source: 'Apollo', notes: `apollo_id:${p.id}` })) added++;
  await addUsage('apollo', companyId, 'people-search', 0, true, 'search is not charged by this app'); await logEvent('contact', `${added} name${added === 1 ? '' : 's'} charted at ${c.name} via Apollo (emails not yet revealed).`, companyId); return { ok: true as const, added };
}
export async function apolloReveal(contactId: number) {
  if (!process.env.APOLLO_API_KEY) return { ok: false as const, error: 'No Apollo key is set.' }; if (await exhausted('apollo')) return { ok: false as const, error: 'Apollo credits for this month are used up (by this app\'s own count).' };
  const [c] = await q<any>(`SELECT * FROM voyage_contacts WHERE id=$1`, [contactId]); const id = c?.notes?.match(/apollo_id:(\S+)/)?.[1]; if (!id) return { ok: false as const, error: 'This contact did not come from Apollo.' };
  const r = await fetch('https://api.apollo.io/api/v1/people/match', { method: 'POST', headers: apolloHeaders(), body: JSON.stringify({ id, reveal_personal_emails: false }), signal: T() }); const j: any = await r.json().catch(() => ({}));
  if (!r.ok) { await addUsage('apollo', c.company_id, 'reveal', 0, false, `HTTP ${r.status}`); return { ok: false as const, error: `Apollo returned ${r.status}: ${j?.error ?? j?.message ?? ''}` }; }
  await addUsage('apollo', c.company_id, 'reveal', 1); const e = j.person?.email;
  if (!e || /not_unlocked|email_not/.test(e)) return { ok: true as const, email: null, note: 'Apollo has no email for this person.' };
  await q(`UPDATE voyage_contacts SET email=$2, email_status=$3, email_source=$4, linkedin_url=COALESCE(linkedin_url,$5) WHERE id=$1`, [contactId, e, j.person.email_status === 'verified' ? 'verified' : 'reported', `apollo:${j.person.email_status ?? 'unchecked'}`, j.person.linkedin_url ?? null]); return { ok: true as const, email: e };
}

// ---------- official website contacts (via search; only emails literally present in the text are kept) ----------
export async function websiteContacts(companyId: number) {
  const [c] = await q<any>(`SELECT name, website FROM voyage_companies WHERE id=$1`, [companyId]); const d = host(c.website);
  const res = await runQueries({ a: d ? `site:${d} crewing recruitment careers contact email` : `${c.name} crewing recruitment careers contact email official website`, b: `${c.name} second officer recruitment email apply crewing department` });
  const text = res.map(r => r.text).join('\n'); if (!text.trim()) return { ok: false as const, error: 'No web search service returned results.' };
  const emails = [...new Set(text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? [])]; const urls = res.flatMap(r => r.sources.map(s => s.uri));
  let added = 0; const skipped: string[] = [];
  for (const e of emails.slice(0, 15)) { const official = d && e.toLowerCase().endsWith('@' + d); if (!official && !(d === null)) { skipped.push(e); continue; }
    if (await addContact(companyId, { email: e, status: 'reported', source: 'company website / web search', emailSource: `appears in search text; ${official ? 'domain matches the company website' : 'company website not recorded, domain unchecked'}`, notes: 'Generic or published address. Confirm it before relying on it.', position: undefined })) added++; }
  const links = urls.filter(u => /career|crew|recruit|contact|about/i.test(u)).slice(0, 5);
  return { ok: true as const, added, skippedOtherDomains: skipped.length, helpfulLinks: links };
}
