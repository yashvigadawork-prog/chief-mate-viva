import { q } from '../db';
import { withKeys, TEXT_MODEL } from '../keys';
import { problems } from './checks';
import { fill, greetName, splitSubject, templateFor, type TplKey } from './template';
export { problems };

const parse = (t: string) => { const m = t.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } };
export async function loadProfile() { return ((await q<any>(`SELECT data FROM voyage_profile WHERE id=1`))[0]?.data ?? {}) as Record<string, string>; }

type Fact = { claim: string; uri: string | null };
async function context(companyId: number, contactId?: number | null) {
  const [c] = await q<any>(`SELECT * FROM voyage_companies WHERE id=$1`, [companyId]); const profile = await loadProfile();
  const contact = contactId ? (await q<any>(`SELECT * FROM voyage_contacts WHERE id=$1 AND company_id=$2`, [contactId, companyId]))[0] : null;
  // The company line may only rest on researched, sourced findings. Never seafarer anecdotes.
  const facts: Fact[] = []; for (const k of ['stability', 'safety', 'pay', 'welfare']) for (const f of c.research?.criteria?.[k]?.findings ?? []) if (f.type !== 'seafarer_anecdote' && f.claim) facts.push({ claim: f.claim, uri: f.sources?.[0]?.uri ?? null });
  return { c, profile, contact, facts: facts.slice(0, 8) };
}

// Facts a warm "I value..." sentence cannot honestly rest on: fleet size, "no information found", pay figures.
const UNUSABLE = /no specific|not provided|not established|not available|unknown|\b\d[\d,]*\s+(vessels|ships)\b|fleet of \d|salary|wages|rs\.|\bUSD\b/i;
const STOP = new Set(['value', 'appreciate', 'commitment', 'fleet', 'focus', 'hope', 'good', 'aligns', 'perform', 'well', 'your', 'with', 'that', 'this', 'team', 'would', 'their']);
const stems = (t: string) => new Set((t.toLowerCase().match(/[a-z]{5,}/g) ?? []).filter(w => !STOP.has(w)).map(w => w.slice(0, 5)));
const norm = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();

// The one sentence the AI writes: warm, about ONE real researched fact, never the opener. Falls back to a line that claims nothing about the company.
// The model must copy the fact it used; the code checks that copy against the real list and that the sentence really draws on it, so the source shown is never wrong.
export async function companyLine(c: { name: string }, all: Fact[], avoid?: string) {
  const fallback = { line: `I would value the opportunity to grow with ${c.name}.`, source: null as Fact | null };
  const facts = all.filter(f => !UNUSABLE.test(f.claim));
  if (!facts.length) return fallback;
  const prompt = `Write ONE sentence for a job-application email from a Second Officer to ${c.name}.

FACTS ABOUT THE COMPANY (from research):
${facts.map(f => `- ${f.claim}`).join('\n')}

Pick the ONE fact a seafarer would most genuinely value (crew training, safety, welfare, stability, reputation). Write one warm first-person sentence, under 25 words, saying he values or appreciates that about the company and hopes to be a good fit or can perform well there.
Style examples: "I value your focus on crew training and development, and I hope to be a good fit for your fleet." / "Your commitment to safety aligns with how I work, and I feel I can perform well in your fleet."
Rules: use only the chosen fact. Add no detail, number, name or claim that is not in it. No ship counts or fleet size. Not a question. No flattery beyond the fact. If no fact is suitable, return {"fact":"","line":""}.
${avoid ? `Write a different sentence from this one, and use a different fact if you can: "${avoid}"\n` : ''}Reply ONLY JSON: {"fact":"<copy the chosen fact exactly as listed>","line":""}`;
  for (let i = 0; i < 2; i++) { // one retry: the model sometimes returns an unusable answer
    try {
      const j = parse((await withKeys(ai => ai.models.generateContent({ model: TEXT_MODEL, contents: prompt, config: { temperature: avoid ? 0.9 : 0.3 } }))).text ?? '');
      const line = String(j?.line ?? '').trim(); const f = facts.find(x => norm(x.claim) === norm(String(j?.fact ?? '')));
      const shared = f ? [...stems(line)].some(w => stems(f.claim).has(w)) : false;
      // Digits are rejected: a number in this line would be a claim nobody checked.
      if (f && shared && line && line.length <= 220 && !/\d/.test(line)) return { line, source: f };
    } catch { /* AI unavailable: use the plain line, never block drafting */ }
  }
  return fallback;
}
export async function companyLineFor(companyId: number, avoid?: string) { const { c, facts } = await context(companyId); return companyLine(c, facts, avoid); }

export async function draftEmail(companyId: number, contactId: number | null, type: 'initial' | 'followup1' | 'followup2' | 'retouch') {
  const { c, profile, contact, facts } = await context(companyId, contactId);
  const tpl = templateFor(profile, `tpl_${type}` as TplKey);
  const cl = tpl.includes('{Company line}') ? await companyLine(c, facts) : null; // only the first email has a company line
  const { subject: s0, body } = splitSubject(fill(tpl, { name: greetName(contact?.name), company: c.name, line: cl?.line }));
  const [orig] = await q<any>(`SELECT subject FROM voyage_messages WHERE company_id=$1 AND channel='email' AND type='initial' AND status='sent' ORDER BY sent_at LIMIT 1`, [companyId]);
  const subject = type !== 'initial' && orig?.subject ? (orig.subject.startsWith('Re:') ? orig.subject : `Re: ${orig.subject}`) : (s0 ?? 'Application for Second Officer');
  return { ok: true as const, subject, body, toEmail: contact?.email ?? null, problems: problems({ subject, body }, c.name), companyLine: cl?.line ?? null, lineSource: cl?.source ?? null };
}

export async function draftLinkedIn(companyId: number, contactId: number | null) {
  const { c, profile, contact } = await context(companyId, contactId);
  const message = fill(templateFor(profile, 'tpl_linkedin'), { name: greetName(contact?.name), company: c.name });
  return { ok: true as const, message, searchUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${c.name} ${contact?.name ?? 'crewing manager'}`)}`, titles: ['Crewing Manager', 'Crew Manager', 'Recruitment Manager', 'Manning Manager', 'Marine Personnel Manager', 'Fleet Personnel Manager', 'Head of Crewing'] };
}
