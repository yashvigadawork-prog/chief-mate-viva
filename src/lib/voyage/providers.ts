import { q } from '../db';
import { host, runQueries } from './research';
import { cleanPhone } from './phone';
import { classify, type Label } from './relevance';
import { findHits, htmlToText, pair } from './pages';
import { logEvent } from './core';

const month = () => new Date().toISOString().slice(0, 7);
const T = () => AbortSignal.timeout(15000);

// ---------- usage tracking, per provider ----------
export async function addUsage(provider: 'hunter', companyId: number | null, action: string, credits: number, ok = true, note?: string) {
  await q(`INSERT INTO voyage_usage_log(provider,company_id,action,credits,ok,note) VALUES ($1,$2,$3,$4,$5,$6)`, [provider, companyId, action, credits, ok, note ?? null]);
}
export async function usage() {
  const p = month(); const out: any = {};
  for (const prov of ['hunter'] as const) {
    const [l] = await q<any>(`SELECT COALESCE(sum(credits) FILTER (WHERE ok),0)::float AS used FROM voyage_usage_log WHERE provider=$1 AND to_char(at,'YYYY-MM')=$2`, [prov, p]);
    const [u] = await q<any>(`SELECT * FROM voyage_usage WHERE provider=$1 AND period=$2`, [prov, p]);
    const configured = !!process.env.HUNTER_API_KEY;
    out[prov] = u?.source === 'provider' ? { configured, source: 'provider', used: Number(u.used), allowance: Number(u.allowance), remaining: Number(u.remaining), resetAt: u.reset_at, checkedAt: u.updated_at }
      : { configured, source: 'estimate', used: l.used, allowance: null, remaining: null, resetAt: null, note: 'Press "Check Hunter balance" to read the real balance.' };
  }
  return out;
}
export async function exhausted(provider: 'hunter') { const u = (await usage())[provider]; return u.remaining != null && u.remaining <= 0; }

// ---------- Hunter: real balance from the account endpoint ----------
export async function hunterBalance() {
  const k = process.env.HUNTER_API_KEY; if (!k) return { ok: false as const, error: 'No Hunter key is set.' };
  const r = await fetch(`https://api.hunter.io/v2/account?api_key=${k}`, { signal: T() }); const j: any = await r.json().catch(() => ({})); if (!r.ok) return { ok: false as const, error: j?.errors?.[0]?.details ?? `Hunter returned ${r.status}` };
  const c = j.data?.requests?.credits ?? j.data?.requests?.searches; const used = Number(c?.used ?? 0), avail = Number(c?.available ?? 0);
  await q(`INSERT INTO voyage_usage(provider,period,used,allowance,remaining,source,reset_at) VALUES ('hunter',$1,$2,$3,$4,'provider',$5) ON CONFLICT (provider,period) DO UPDATE SET used=$2, allowance=$3, remaining=$4, source='provider', reset_at=$5, updated_at=now()`, [month(), used, avail, Math.max(0, avail - used), j.data?.reset_date ?? null]);
  return { ok: true as const, used, available: avail, resetDate: j.data?.reset_date ?? null, plan: j.data?.plan_name };
}
type NewContact = { name?: string; position?: string; email?: string | null; status: string; source: string; emailSource?: string; linkedin?: string; notes?: string; phone?: string | null; phoneSource?: string; label?: Label; evidence?: string; evidenceUrl?: string };
const addContact = async (companyId: number, c: NewContact) => {
  const ph = cleanPhone(c.phone);
  const dup = c.email ? await q(`SELECT 1 FROM voyage_contacts WHERE company_id=$1 AND lower(email)=lower($2)`, [companyId, c.email])
    : ph ? await q(`SELECT 1 FROM voyage_contacts WHERE company_id=$1 AND phone=$2 UNION SELECT 1 FROM voyage_companies WHERE id=$1 AND phone=$2`, [companyId, ph.num])
    : await q(`SELECT 1 FROM voyage_contacts WHERE company_id=$1 AND lower(name)=lower($2)`, [companyId, c.name ?? '']);
  if (dup.length) return false;
  await q(`INSERT INTO voyage_contacts(company_id,name,position,email,email_status,email_source,linkedin_url,source,notes,phone,phone_source,purpose,region,evidence,evidence_url) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [companyId, c.name ?? null, c.position ?? null, c.email ?? null, c.email ? c.status : 'none', c.emailSource ?? null, c.linkedin ?? null, c.source, c.notes ?? null, ph?.num ?? null, ph ? (c.phoneSource ?? c.source) : null, c.label?.purpose ?? 'unknown', c.label?.region ?? 'unknown', c.evidence ? c.evidence.slice(0, 400) : null, c.evidenceUrl ?? null]); return true;
};
export async function hunterSearch(companyId: number) {
  const k = process.env.HUNTER_API_KEY; if (!k) return { ok: false as const, error: 'No Hunter key is set (HUNTER_API_KEY).' };
  if (await exhausted('hunter')) return { ok: false as const, error: 'Hunter credits for this month are used up. Use LinkedIn, the company website or manual research.' };
  const [c] = await q<any>(`SELECT name, website FROM voyage_companies WHERE id=$1`, [companyId]); const d = host(c.website); if (!d) return { ok: false as const, error: 'This company has no website recorded yet. Research it or add the website first.' };
  const r = await fetch(`https://api.hunter.io/v2/domain-search?domain=${d}&limit=10&department=hr&api_key=${k}`, { signal: T() }); const j: any = await r.json().catch(() => ({}));
  if (!r.ok) { await addUsage('hunter', companyId, 'domain-search', 0, false, `HTTP ${r.status}`); return { ok: false as const, error: j?.errors?.[0]?.details ?? `Hunter returned ${r.status}` }; }
  await addUsage('hunter', companyId, 'domain-search', 1); let added = 0;
  for (const e of j.data?.emails ?? []) {
    const role = [e.position, e.department].filter(Boolean).join(', '); const src = e.sources?.[0]?.uri as string | undefined;
    const label = classify({ email: e.value, phone: cleanPhone(e.phone_number)?.num, position: role, context: role, url: src });
    if (await addContact(companyId, { name: [e.first_name, e.last_name].filter(Boolean).join(' ') || undefined, position: e.position ?? undefined, email: e.value, status: e.verification?.status === 'valid' ? 'verified' : 'reported', source: 'Hunter', emailSource: `hunter:${e.verification?.status ?? 'unchecked'} (confidence ${e.confidence ?? '?'})`, linkedin: e.linkedin ?? undefined, phone: e.phone_number, phoneSource: 'Hunter', label, evidence: `Hunter lists this person as: ${role || 'no job title given'}.`, evidenceUrl: src })) added++;
  }
  await hunterBalance().catch(() => {}); await logEvent('contact', `${added} contact${added === 1 ? '' : 's'} charted at ${c.name} via Hunter.`, companyId); return { ok: true as const, added, found: (j.data?.emails ?? []).length };
}
export async function hunterVerify(contactId: number) {
  const k = process.env.HUNTER_API_KEY; if (!k) return { ok: false as const, error: 'No Hunter key is set.' }; if (await exhausted('hunter')) return { ok: false as const, error: 'Hunter credits for this month are used up.' };
  const [c] = await q<any>(`SELECT * FROM voyage_contacts WHERE id=$1`, [contactId]); if (!c?.email) return { ok: false as const, error: 'No email to verify.' };
  const r = await fetch(`https://api.hunter.io/v2/email-verifier?email=${encodeURIComponent(c.email)}&api_key=${k}`, { signal: T() }); const j: any = await r.json().catch(() => ({})); if (!r.ok) return { ok: false as const, error: j?.errors?.[0]?.details ?? `Hunter returned ${r.status} (the verifier may not be on your plan)` };
  await addUsage('hunter', c.company_id, 'email-verifier', 0.5); const st = j.data?.status; await q(`UPDATE voyage_contacts SET email_status=$2, email_source=$3 WHERE id=$1`, [contactId, st === 'valid' ? 'verified' : 'unverified', `hunter verifier: ${st}`]); return { ok: true as const, status: st };
}

// ---------- the company's own pages (read for real: the email or number must be written on the page) ----------
const PATHS = ['/contact', '/contact-us', '/contacts', '/careers', '/career', '/crewing', '/seafarers', '/seafarer-recruitment', '/join-us', '/recruitment', '/offices', '/about-us/offices', '/locations'];
const sameSite = (u: string, d: string) => { const h = host(u); return h === d || !!h?.endsWith('.' + d); };
async function readPage(url: string, d: string): Promise<{ url: string; text: string } | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; VOYAGE personal job-search contact check)', accept: 'text/html' } });
    if (!r.ok || !sameSite(r.url, d) || !/html|text/i.test(r.headers.get('content-type') ?? '')) return null; // a redirect to another site is ignored
    return { url: r.url, text: htmlToText((await r.text()).slice(0, 600_000)) };
  } catch { return null; }
}

export async function websiteContacts(companyId: number) {
  const [c] = await q<any>(`SELECT name, website FROM voyage_companies WHERE id=$1`, [companyId]); const d = host(c.website);
  if (!d) return { ok: false as const, error: 'This company has no website recorded yet. Research it or add the website first, then search again.' };
  const origin = `https://${d}`; const urls = new Set<string>([origin, ...PATHS.map(p => origin + p), `https://www.${d}/contact`]);
  // Ask the search services for the right pages (India crewing and recruitment), but only the company's own pages are read.
  const res = await runQueries({ a: `site:${d} India crewing seafarer officers recruitment contact`, b: `${c.name} India crewing department deck officers recruitment contact Mumbai` }).catch(() => []);
  for (const u of res.flatMap(r => r.sources.map(s => s.uri))) if (urls.size < 18 && sameSite(u, d)) urls.add(u);
  const pages = (await Promise.all([...urls].map(u => readPage(u, d)))).filter((p): p is { url: string; text: string } => !!p && p.text.length > 80);
  if (!pages.length) return { ok: false as const, error: `Could not read any page on ${d} (the site may block automated reading or build its pages with scripts). Look at the page yourself using the links below, and add what you find by hand.` };
  let added = 0, found = 0; const seen = new Set<string>(); const used: string[] = [];
  for (const pg of pages) for (const row of pair(findHits(pg.text))) {
    if (row.email && !(row.email.endsWith('@' + d) || row.email.endsWith('.' + d))) continue; // somebody else's address (a partner, a press contact)
    const key = row.email ?? row.phone!; if (seen.has(key)) continue; seen.add(key); found++;
    const label = classify({ email: row.email, phone: row.phone, context: row.window, url: pg.url });
    let path = pg.url; try { path = new URL(pg.url).pathname || '/'; } catch { /* keep the full address */ }
    if (await addContact(companyId, { position: `Published on ${path}`, email: row.email ?? null, status: 'reported', source: 'company website (page read)', emailSource: `written on ${pg.url}`, phone: row.phone, phoneSource: `written on ${pg.url}`, label, evidence: row.window, evidenceUrl: pg.url, notes: label.why })) { added++; if (!used.includes(pg.url)) used.push(pg.url); } }
  await logEvent('contact', `${added} published contact${added === 1 ? '' : 's'} read from ${pages.length} page${pages.length === 1 ? '' : 's'} on ${d} for ${c.name}.`, companyId);
  return { ok: true as const, added, found, pagesRead: pages.length, helpfulLinks: used.slice(0, 5) };
}
