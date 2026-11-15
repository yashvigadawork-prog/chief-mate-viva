import { q } from '../db';
import { withKeys, TEXT_MODEL } from '../keys';
import { webSearch } from '../websearch';
import { companyKey, logEvent } from './core';
import { evaluate, type Prefs } from './prefs';

const parse = (t: string) => { const m = t.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } };
const host = (u?: string | null) => { try { return u ? new URL(u.startsWith('http') ? u : `https://${u}`).hostname.replace(/^www\./, '') : null; } catch { return null; } };
export { host };

type QR = { id: string; criterion: string; query: string; provider: string | null; text: string; sources: { title?: string; uri: string }[] };
export async function runQueries(queries: Record<string, string>): Promise<QR[]> {
  return Promise.all(Object.entries(queries).map(async ([criterion, query], i) => { const r = await webSearch(query); return { id: `Q${i + 1}`, criterion, query, provider: r?.provider ?? null, text: r?.text ?? '', sources: r?.sources ?? [] }; }));
}

// Researches one company on Warren's four criteria. Every finding must cite a search result; no ratings or weights are invented.
export async function researchCompany(id: number) {
  const [c] = await q<any>(`SELECT * FROM voyage_companies WHERE id=$1`, [id]); if (!c) throw new Error('No such company');
  const n = c.name.replace(/\(.*?\)/g, '').trim();
  const res = await runQueries({ pay: `${n} ship management seafarer salary pay reputation`, safety: `${n} safety record vessel condition port state control detentions`, stability: `${n} company history fleet size owned managed vessels bulk carriers container ships`, welfare: `${n} seafarers crew welfare working conditions reviews contract leave`, contact: `${n} official website crewing recruitment careers contact`, trade: `${n} fleet trading routes regions ports served` });
  if (!res.some(r => r.text)) return { ok: false as const, error: 'No web search service returned results, so nothing could be researched.' };
  const prompt = `Research summary for a Second Officer job seeker. Use ONLY the search results below. Do not use outside knowledge. A missing fact is "not established". Absence of negative reports is NOT evidence of good performance.
COMPANY: ${c.name}
${res.map(r => `[${r.id}] (${r.criterion}) results:\n${r.text.slice(0, 2600) || '(none)'}\nURLs: ${r.sources.map(s => s.uri).join(' ')}`).join('\n\n')}

Return ONLY JSON:
{"fleet":{"types":["bulk carrier"],"size":null,"hq":null,"website":null,"src":["Q3"]},
"criteria":{"pay":{"sufficiency":"none|thin|sufficient","summary":"","findings":[{"claim":"","type":"independently_verified|company_claim|seafarer_anecdote","src":["Q1"],"date":null}]},"safety":{...},"stability":{...},"welfare":{...}},
"tier":{"value":"1|2|3|null","status":"supported|provisional|insufficient","reason":"","missing":[""]},
"facts":{"pay_min":null,"pay_currency":null,"contract_months":null,"leave_ratio":null,"avg_age":null,"flags":[],"trading_areas":[]}}
Rules: each finding needs a src id. "type": independently_verified = from an independent report or regulator/industry body; company_claim = from the company itself; seafarer_anecdote = from seafarer comments. Put a number or date only if the text states it. "facts" fields only if explicitly stated for this company, else null/[] . Tier meaning (no numeric scoring): 1 = strong evidence across the criteria for a third-party manager; 2 = good or mixed evidence; 3 = owner-operator with its own fleet (may recruit slower). If the evidence is thin say "provisional" or "insufficient" and value may be null. List what is missing.`;
  let j: any = null; for (let i = 0; i < 2 && !j?.criteria; i++) j = parse((await withKeys(ai => ai.models.generateContent({ model: TEXT_MODEL, contents: prompt, config: { temperature: 0.1 } }))).text ?? '');
  if (!j?.criteria) return { ok: false as const, error: 'The research step did not return a usable result. Try again.' };
  const byId = Object.fromEntries(res.map(r => [r.id, r])); const valid = (s?: string[]) => (s ?? []).filter(x => byId[x]);
  const criteria: any = {}; for (const k of ['pay', 'safety', 'stability', 'welfare']) { const x = j.criteria[k] ?? {};
    criteria[k] = { sufficiency: ['none', 'thin', 'sufficient'].includes(x.sufficiency) ? x.sufficiency : 'none', summary: String(x.summary ?? '').slice(0, 600),
      findings: (x.findings ?? []).map((f: any) => ({ claim: String(f.claim ?? '').slice(0, 400), type: ['independently_verified', 'company_claim', 'seafarer_anecdote'].includes(f.type) ? f.type : 'seafarer_anecdote', date: f.date ?? null, sources: valid(f.src).flatMap(s => byId[s].sources.slice(0, 3)) })).filter((f: any) => f.claim && f.sources.length) }; }
  const fleetOk = valid(j.fleet?.src).length > 0; const websiteSrc = valid(j.fleet?.src).length && j.fleet?.website ? String(j.fleet.website) : null;
  const factsIn = j.facts ?? {}; const facts: any = {}; for (const [k, v] of Object.entries(factsIn)) if (v != null && !(Array.isArray(v) && !v.length)) facts[k] = v;
  const fleet = { ...(fleetOk ? { types: (j.fleet.types ?? []).map(String), size: j.fleet.size ?? undefined } : {}), ...facts, source: 'web research (reported, not independently verified)' };
  const tierVal = ['1', '2', '3'].includes(String(j.tier?.value)) ? String(j.tier.value) : null; const tierStatus = ['supported', 'provisional', 'insufficient'].includes(j.tier?.status) ? j.tier.status : 'insufficient';
  const allSources = res.flatMap(r => r.sources.map(s => ({ ...s, criterion: r.criterion }))); const seen = new Set<string>(); const sources = allSources.filter(s => !seen.has(s.uri) && seen.add(s.uri));
  const [prev] = await q<any>(`SELECT ai_tier FROM voyage_companies WHERE id=$1`, [id]);
  await q(`UPDATE voyage_companies SET fleet = fleet || $2::jsonb, website = COALESCE(website, $3), hq = COALESCE(hq, $4), research=$5, researched_at=now(), sources=$6, ai_tier=$7, ai_tier_status=$8, ai_tier_reason=$9 WHERE id=$1`,
    [id, JSON.stringify(fleet), websiteSrc, fleetOk && j.fleet?.hq ? String(j.fleet.hq) : null, JSON.stringify({ criteria, missing: j.tier?.missing ?? [] }), JSON.stringify(sources), tierVal, tierStatus, String(j.tier?.reason ?? '').slice(0, 800)]);
  await q(`INSERT INTO voyage_research_log(company_id,criteria,findings,sources,tier_reco,tier_changed_from) VALUES ($1,$2,$3,$4,$5,$6)`, [id, JSON.stringify(res.map(r => ({ id: r.id, criterion: r.criterion, query: r.query, via: r.provider }))), JSON.stringify(criteria), JSON.stringify(sources), JSON.stringify({ value: tierVal, status: tierStatus, reason: j.tier?.reason }), prev?.ai_tier ?? null]);
  const prefs = ((await q<any>(`SELECT data FROM voyage_prefs WHERE id=1`))[0]?.data ?? {}) as Prefs; const [c2] = await q<any>(`SELECT name, fleet, research FROM voyage_companies WHERE id=$1`, [id]); const ev = evaluate(prefs, c2);
  await q(`UPDATE voyage_companies SET pref_status=$2, pref_detail=$3 WHERE id=$1`, [id, ev.status, JSON.stringify(ev.checks)]);
  await logEvent('research', `Charts updated: ${c.name} researched (${tierStatus} tier ${tierVal ?? 'not set'}).`, id);
  return { ok: true as const, tier: tierVal, status: tierStatus };
}

// FIND MORE COMPANIES: on demand only. Candidates are never added to the working list until Warren adds them.
const QUERIES = ['list of third party ship management companies bulk carriers container ships crewing', 'ship management companies recruiting second officers bulk carrier container vessel', 'top ship managers by fleet size crew manning India', 'bulk carrier operators and managers Asia crewing recruitment', 'container ship managers seafarer recruitment careers', 'ship management company seafarer careers apply second officer', 'crewing and manning agents for shipping companies India second officer', 'leading shipowners bulk carrier fleet operators technical management'];
export async function findCompanies() {
  const picks = [...QUERIES].sort(() => Math.random() - 0.5).slice(0, 5);
  const res = await runQueries(Object.fromEntries(picks.map((p, i) => [`q${i}`, p]))); if (!res.some(r => r.text)) return { ok: false as const, error: 'No web search service returned results.' };
  const existing = await q<{ name: string }>(`SELECT name FROM voyage_companies UNION SELECT name FROM voyage_candidates`);
  const prompt = `From ONLY the search results below, list shipping companies (ship managers, shipowners or operators of bulk carriers or container ships) that are named in them. Do not add any company that is not named in the text. Exclude these already-known names: ${existing.map(e => e.name).join(', ')}.
${res.map(r => `[${r.id}] results:\n${r.text.slice(0, 2600)}\nURLs: ${r.sources.map(s => s.uri).join(' ')}`).join('\n\n')}
Return ONLY JSON: {"companies":[{"name":"","website":null,"why":"one line quoting what the source says about them","src":["Q1"]}]} (up to 30). website only if it appears in the text.`;
  const j = parse((await withKeys(ai => ai.models.generateContent({ model: TEXT_MODEL, contents: prompt, config: { temperature: 0.1 } }))).text ?? ''); if (!j?.companies) return { ok: false as const, error: 'Could not read the search results. Try again.' };
  const byId = Object.fromEntries(res.map(r => [r.id, r])); let added = 0, dup = 0; const out: any[] = [];
  for (const x of j.companies) { const name = String(x.name ?? '').trim(); const srcs = (x.src ?? []).filter((s: string) => byId[s]).flatMap((s: string) => byId[s].sources.slice(0, 2)); if (!name || !srcs.length || name.length > 80) continue; const k = companyKey(name); if (!k) continue;
    if ((await q(`SELECT 1 FROM voyage_companies WHERE name_key=$1`, [k])).length || (await q(`SELECT 1 FROM voyage_candidates WHERE name_key=$1`, [k])).length) { dup++; continue; }
    await q(`INSERT INTO voyage_candidates(name,name_key,website,why,sources) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, [name, k, x.website ? String(x.website) : null, String(x.why ?? '').slice(0, 300), JSON.stringify(srcs)]); added++; out.push(name); }
  await logEvent('discovery', `Charts scanned: ${added} new port${added === 1 ? '' : 's'} spotted on the horizon.`);
  return { ok: true as const, added, duplicatesSkipped: dup, names: out };
}
