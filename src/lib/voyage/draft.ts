import { q } from '../db';
import { withKeys, TEXT_MODEL } from '../keys';
import { problems } from './checks';
export { problems };

const parse = (t: string) => { const m = t.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } };
export async function loadProfile() { return ((await q<any>(`SELECT data FROM voyage_profile WHERE id=1`))[0]?.data ?? {}) as Record<string, string>; }

async function context(companyId: number, contactId?: number | null) {
  const [c] = await q<any>(`SELECT * FROM voyage_companies WHERE id=$1`, [companyId]); const profile = await loadProfile();
  const contact = contactId ? (await q<any>(`SELECT * FROM voyage_contacts WHERE id=$1 AND company_id=$2`, [contactId, companyId]))[0] : null;
  // Company facts are optional colour. Only sourced ones, never seafarer anecdotes.
  const facts: string[] = []; for (const k of ['stability', 'safety', 'pay', 'welfare']) for (const f of c.research?.criteria?.[k]?.findings ?? []) if (f.type !== 'seafarer_anecdote') facts.push(f.claim);
  const fleet = c.fleet?.types?.length ? `Fleet types per research: ${c.fleet.types.join(', ')}.` : 'Fleet types unknown.';
  return { c, profile, contact, facts: facts.slice(0, 6), fleet };
}
export const signature = (p: any) => ['Yours sincerely,', p.full_name || '[your name]', p.signature_title || 'Second Officer', p.cdc_status ? `CDC: ${p.cdc_status}` : null, [p.phone, p.email].filter(Boolean).join(' | ') || null].filter(Boolean).join('\n');

const GOALS = {
  initial: 'FIRST APPLICATION EMAIL. About 80-110 words. Sentence 1: who he is and the role he wants (Second Officer). Then 2-4 short lines with only the facts that matter most to THIS company (vessel type first, then rank/sea time, certificates, anything from a matching [Company] line). Then availability. Then ONE ask: to be considered for upcoming Second Officer vacancies, and say his CV is attached.',
  followup1: 'FIRST FOLLOW-UP, about 7 days after the first email. 2-3 lines, under 50 words. Refer to the earlier email and CV, repeat the one ask, say he is available.',
  followup2: 'SECOND FOLLOW-UP, about 21 days after the first email. 2-3 lines, under 50 words. Polite, still interested, immediately available, no pressure.',
  retouch: 'QUARTERLY REMINDER. 2 lines, under 40 words. Still available, CV attached, grateful to be kept on file.',
};

export async function draftEmail(companyId: number, contactId: number | null, type: keyof typeof GOALS) {
  const { c, profile, contact, facts, fleet } = await context(companyId, contactId);
  if (!profile.facts?.trim()) return { ok: false as const, error: 'Your fact list is empty. Open Setup and fill in "What emails may say about you" first.' };
  const greet = contact?.name ? `Good day ${contact.name.split(' ')[0]},` : 'Good day,';
  const [orig] = await q<any>(`SELECT subject FROM voyage_messages WHERE company_id=$1 AND channel='email' AND type='initial' AND status='sent' ORDER BY sent_at LIMIT 1`, [companyId]);
  const prompt = `Write a job-application email for Warren, a Second Officer. ${GOALS[type]}

HIS FACTS (the ONLY things you may say about him; every number must come from here). A line starting [Company] is a link to that company: use it only if the company below is that company.
${profile.facts}

HOW HE WRITES (match this voice: plain, formal, direct, short sentences; do not copy their content):
${profile.voice ?? ''}

COMPANY: ${c.name}. ${fleet} ${contact ? `RECIPIENT: ${contact.name ?? 'unnamed'}, ${contact.position ?? 'position unknown'}.` : 'No named recipient.'}
OPTIONAL COMPANY FACTS (use one ONLY if it genuinely helps him; never fleet size or number of ships; default is to leave them out): ${facts.join(' | ') || 'none'}

Rules:
- Short and to the point. No repetition, no filler, no long sentences. Every line must carry information a crewing manager needs.
- Layout: one opening sentence, then 3-4 separate short lines (a plain '-' list is fine), then the availability and ask lines. Never one dense paragraph.
- Write names and certificates in full as in his facts; no abbreviations he did not use.
- Pick only the facts relevant to this company's fleet type. He has officer service on bulk carriers only: never imply officer service on container ships or tankers; say cadet-level if you mention them.
- Do not invent anything. Do not claim a vacancy exists. Do not flatter the company.
- No "Dear Sir/Madam". Do not write the greeting or signature; they are added for you.
- Subject: "Second Officer" plus the vessel type that fits the company (bulk carrier / container) and "available immediately", under 70 characters.
Reply ONLY JSON: {"subject":"","body":"","used":["short quote of each fact line you used"]}`;
  let j: any = null; for (let i = 0; i < 2 && !j?.body; i++) j = parse((await withKeys(ai => ai.models.generateContent({ model: TEXT_MODEL, contents: prompt, config: { temperature: 0.3 } }))).text ?? '');
  if (!j?.body) return { ok: false as const, error: 'The drafting step failed. Try again.' };
  let subject = String(j.subject ?? '').trim(); if (type !== 'initial' && orig?.subject) subject = orig.subject.startsWith('Re:') ? orig.subject : `Re: ${orig.subject}`;
  const body = `${greet}\n\n${String(j.body).trim()}\n\n${signature(profile)}`;
  return { ok: true as const, subject, body, toEmail: contact?.email ?? null, problems: problems({ subject, body }, c.name, profile.facts), factUsed: Array.isArray(j.used) ? j.used.join(' | ') : null };
}

export async function draftLinkedIn(companyId: number, contactId: number | null) {
  const { c, profile, contact, fleet } = await context(companyId, contactId);
  if (!profile.facts?.trim()) return { ok: false as const, error: 'Your fact list is empty. Open Setup and fill in "What emails may say about you" first.' };
  const prompt = `Write a LinkedIn note from Warren to ${contact?.name ?? 'a crewing/recruitment person'}${contact?.position ? ` (${contact.position})` : ''} at ${c.name}. Maximum 300 characters, 2-3 short lines, plain and direct, no emojis, no filler.
HIS FACTS (the only things you may say; [Company] lines only if that is this company):
${profile.facts}
HOW HE WRITES: ${(profile.voice ?? '').slice(0, 600)}
${fleet} Say who he is (Second Officer), the one most relevant experience for this company, that he is immediately available, and ask to be considered for Second Officer openings. Do not invent anything, do not claim a vacancy, never imply officer service on container ships or tankers.
Reply ONLY JSON: {"message":""}`;
  const j = parse((await withKeys(ai => ai.models.generateContent({ model: TEXT_MODEL, contents: prompt, config: { temperature: 0.3 } }))).text ?? ''); if (!j?.message) return { ok: false as const, error: 'The drafting step failed. Try again.' };
  return { ok: true as const, message: String(j.message).trim().slice(0, 600), searchUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${c.name} ${contact?.name ?? 'crewing manager'}`)}`, titles: ['Crewing Manager', 'Crew Manager', 'Recruitment Manager', 'Manning Manager', 'Marine Personnel Manager', 'Fleet Personnel Manager', 'Head of Crewing'] };
}
