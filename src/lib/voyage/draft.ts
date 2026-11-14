import { q } from '../db';
import { withKeys, TEXT_MODEL } from '../keys';

const parse = (t: string) => { const m = t.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } };
const GENERIC = /^(opportunity|job application|looking for work|application|second officer|seeking employment|job opportunity)\.?$/i;
export const problems = (m: { subject?: string; body: string }, company: string) => {
  const p: string[] = []; if (/dear sir|dear madam|to whom it may concern/i.test(m.body)) p.push('Uses a generic greeting.');
  if (m.subject != null) { if (GENERIC.test(m.subject.trim()) || m.subject.trim().length < 12) p.push('The subject line is too generic.'); if (!/second officer|2nd officer|2\/o/i.test(m.subject)) p.push('The subject should mention Second Officer.'); }
  if (!m.body.toLowerCase().includes(company.toLowerCase().split(/[ (/]/)[0])) p.push(`The message never mentions ${company}.`); return p;
};

async function context(companyId: number, contactId?: number | null) {
  const [c] = await q<any>(`SELECT * FROM voyage_companies WHERE id=$1`, [companyId]); const profile = ((await q<any>(`SELECT data FROM voyage_profile WHERE id=1`))[0]?.data ?? {});
  const contact = contactId ? (await q<any>(`SELECT * FROM voyage_contacts WHERE id=$1 AND company_id=$2`, [contactId, companyId]))[0] : null;
  // Only facts that came with a source can be used as the "specific opening".
  const facts: string[] = []; for (const k of ['stability', 'safety', 'pay', 'welfare']) for (const f of c.research?.criteria?.[k]?.findings ?? []) if (f.type !== 'seafarer_anecdote') facts.push(`${f.claim} [${f.type}; ${f.sources?.[0]?.uri ?? ''}]`);
  if (c.fleet?.types?.length) facts.unshift(`Fleet types per research: ${c.fleet.types.join(', ')}${c.fleet.size ? `; size ${c.fleet.size}` : ''}`);
  return { c, profile, contact, facts: facts.slice(0, 8) };
}
const profText = (p: any) => `Supplied facts: 8+ years of sea experience across bulk carriers, container vessels and oil/chemical tankers; Second Mate Foreign-Going Certificate of Competency issued by MMD Mumbai; Chief Mate written examinations passed (viva in preparation); immediately available; target role Second Officer on bulk carriers and container ships.${p.extra_background ? ` Additional, entered by Warren: ${p.extra_background}` : ''}`;
export const signature = (p: any) => ['Kind regards,', p.full_name || '[your name]', 'Second Officer (target role) · Second Mate Foreign-Going CoC (MMD Mumbai) · Chief Mate written examinations passed', p.cdc_status ? `CDC: ${p.cdc_status}` : null, 'Available immediately', [p.phone, p.email].filter(Boolean).join(' · ') || null].filter(Boolean).join('\n');

export async function draftEmail(companyId: number, contactId: number | null, type: 'initial' | 'followup1' | 'followup2' | 'retouch') {
  const { c, profile, contact, facts } = await context(companyId, contactId);
  if (type === 'initial' && !facts.length) return { ok: false as const, error: `There are no sourced facts about ${c.name} yet, so a truthful personalised opening cannot be written. Research the company first.` };
  const greet = contact?.name ? `Dear ${contact.name.split(' ')[0]},` : `Dear ${c.name} Crewing Team,`;
  const [orig] = await q<any>(`SELECT subject, sent_at FROM voyage_messages WHERE company_id=$1 AND channel='email' AND type='initial' AND status='sent' ORDER BY sent_at LIMIT 1`, [companyId]);
  const goal = { initial: 'First application email. One specific opening sentence about the company taken from the facts. Then 2-3 lines of Warren\'s most relevant experience for THIS company\'s fleet. Then ONE ask: consideration for an upcoming Second Officer vacancy.', followup1: 'Short first follow-up (about 7 days after the first email). Polite, 3-4 lines, refers to the earlier application, repeats the single ask.', followup2: 'Short second follow-up (about 21 days after the first email). Polite, 3-4 lines, new angle: immediate availability, still interested.', retouch: 'Very short quarterly availability reminder (2-3 lines).' }[type];
  const prompt = `Write a job-application email for Warren, a Second Officer candidate. ${goal}
${profText(profile)}
COMPANY: ${c.name}. ${contact ? `RECIPIENT: ${contact.name ?? 'unnamed'}, ${contact.position ?? 'position unknown'}.` : 'No named recipient.'}
SOURCED FACTS ABOUT THE COMPANY (only these may be stated as fact about the company): ${facts.join(' | ') || 'none'}
Rules: do NOT invent anything (no vessel names, dates, certificates, achievements, salary, vacancies). Do not claim a vacancy exists. No "Dear Sir/Madam". The specific subject must name the role (Second Officer), ideally the vessel type, and may mention immediate availability. Match experience to the fleet type from the facts (bulk carrier / container); mention tanker experience only if the fleet includes tankers. Plain, warm, professional; no flattery. Body must not include the greeting or the signature.
Reply ONLY JSON: {"subject":"","body":"","fact_used":"which sourced fact the opening uses"}`;
  let j: any = null; for (let i = 0; i < 2 && !j?.body; i++) j = parse((await withKeys(ai => ai.models.generateContent({ model: TEXT_MODEL, contents: prompt, config: { temperature: 0.4 } }))).text ?? '');
  if (!j?.body) return { ok: false as const, error: 'The drafting step failed. Try again.' };
  let subject = String(j.subject ?? '').trim(); if (type !== 'initial' && orig?.subject) subject = orig.subject.startsWith('Re:') ? orig.subject : `Re: ${orig.subject}`;
  const body = `${greet}\n\n${String(j.body).trim()}\n\n${signature(profile)}`;
  return { ok: true as const, subject, body, toEmail: contact?.email ?? null, problems: problems({ subject, body }, c.name), factUsed: j.fact_used ?? null };
}

export async function draftLinkedIn(companyId: number, contactId: number | null) {
  const { c, profile, contact, facts } = await context(companyId, contactId);
  const prompt = `Write a LinkedIn connection/message note from Warren to ${contact?.name ?? 'a crewing/recruitment person'}${contact?.position ? ` (${contact.position})` : ''} at ${c.name}. 2-3 short lines, maximum 300 characters. ${profText(profile)}
Sourced facts about the company (only these may be stated as fact): ${facts.join(' | ') || 'none'}.
One clear reason for reaching out: to be considered for Second Officer openings on bulk carriers/container ships. Mention the one experience most relevant to the company's fleet. Do not invent anything, do not claim a vacancy, no generic template wording, no emojis. Reply ONLY JSON: {"message":""}`;
  const j = parse((await withKeys(ai => ai.models.generateContent({ model: TEXT_MODEL, contents: prompt, config: { temperature: 0.4 } }))).text ?? ''); if (!j?.message) return { ok: false as const, error: 'The drafting step failed. Try again.' };
  return { ok: true as const, message: String(j.message).trim().slice(0, 600), searchUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${c.name} ${contact?.name ?? 'crewing manager'}`)}`, titles: ['Crewing Manager', 'Crew Manager', 'Recruitment Manager', 'Manning Manager', 'Marine Personnel Manager', 'Fleet Personnel Manager', 'Head of Crewing'] };
}
