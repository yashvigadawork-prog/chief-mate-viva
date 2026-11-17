// Message templates. Warren edits these in Setup; code only fills the placeholders, so nothing else in a message can change.
// No imports on purpose: the Setup screen (client) and the drafter (server) both use this file.
// Placeholders: {Name} greeting name, {Company} company name, {Anglo-Eastern} "Anglo-Eastern" (or "your company" when writing to them), {Company line} the one AI-written sentence.

export type TplKey = 'tpl_initial' | 'tpl_followup1' | 'tpl_followup2' | 'tpl_retouch' | 'tpl_linkedin' | 'tpl_network';
export const TPL_KEYS: TplKey[] = ['tpl_initial', 'tpl_followup1', 'tpl_followup2', 'tpl_retouch', 'tpl_linkedin', 'tpl_network'];
export const TPL_LABEL: Record<TplKey, string> = { tpl_initial: 'First email (includes the subject line)', tpl_followup1: 'Follow-up 1 (about day 7)', tpl_followup2: 'Follow-up 2 (about day 21)', tpl_retouch: 'Quarterly reminder', tpl_linkedin: 'LinkedIn message (keep under 300 characters)', tpl_network: 'Message to people I know (WhatsApp or text)' };

const SIGN = 'Best regards,\nWarren Wayne Fernandes\nSecond Officer\n+91 7506800469';

export const DEFAULTS: Record<TplKey, string> = {
  tpl_initial: `Subject: Application for Second Officer | available immediately | Warren Fernandes

Dear {Name},

I am writing to apply for the position of Second Officer with {Company}. I am available to join immediately.

I have 44+ months of sea time, including 3 ships during my cadetship and training with {Anglo-Eastern}.

Experience and strengths
• Seatime as 2nd Officer: 13+ months on bulk carriers
• Open to: bulk carriers, container ships
• Skills: ECDIS (four systems), Bridge Team Management, Ship Security Officer
I have kept independent navigational watches on ocean and coastal passages with a clean record.

Licence and documents
• CoC: Second Mate (Foreign-Going), MMD Mumbai, valid
• Indian national, passport and CDC valid
• INDOS 15NL0501
• Chief Mate: Phase 1 and Phase 2 passed, Function 1 and 3 cleared

{Company line}

Please find attached my CV for your review. I look forward to a positive response.

${SIGN}`,
  tpl_followup1: `Dear {Name},

I am following up on my application for the position of Second Officer with {Company}. I remain available to join immediately.

Please find my CV attached again for your convenience. I look forward to a positive response.

${SIGN}`,
  tpl_followup2: `Dear {Name},

I am writing again regarding my application for Second Officer with {Company}. I remain very interested in joining your fleet and am available to join immediately.

Please find my CV attached. I look forward to hearing from you.

${SIGN}`,
  tpl_retouch: `Dear {Name},

I hope you are keeping well. I remain available for Second Officer positions with {Company} and would be grateful to be kept on file for future vacancies.

Please find my CV attached. I look forward to hearing from you.

${SIGN}`,
  tpl_network: `Hello {Name}, how are you doing?`,
  tpl_linkedin: `Hello {Name}, I am a Second Officer (Second Mate FG, MMD Mumbai) with 44+ months of sea time, including 13+ months as 2nd Officer on bulk carriers, available immediately. I would be grateful to be considered for Second Officer openings with {Company}.`,
};

export const FALLBACK_NAME = 'Crewing Team';
const TITLE = /^(capt|captain|mr|mrs|ms|miss|dr)\.?$/i;
// "Priya Menon" -> "Priya"; "Capt. Singh" -> "Capt. Singh"; nobody named -> "Crewing Team".
export function greetName(full?: string | null) {
  const t = (full ?? '').trim().split(/\s+/).filter(Boolean);
  if (!t.length) return FALLBACK_NAME;
  if (TITLE.test(t[0])) return t[1] ? `${t[0]} ${t[1]}` : FALLBACK_NAME;
  return t[0];
}

export const isAngloEastern = (company: string) => /anglo[\s-]*eastern/i.test(company);

// Function replacers, so a "$" in a company name can never be read as a replacement pattern.
export function fill(tpl: string, v: { name: string; company: string; line?: string | null }) {
  return tpl
    .replace(/\{Name\}/g, () => v.name)
    .replace(/\{Company\}/g, () => v.company)
    .replace(/\{Anglo-Eastern\}/g, () => (isAngloEastern(v.company) ? 'your company' : 'Anglo-Eastern'))
    .replace(/\{Company line\}/g, () => v.line ?? '')
    .replace(/\n{3,}/g, '\n\n').trim();
}

// The first email template starts with "Subject: ...". Other templates have no subject line.
export function splitSubject(filled: string): { subject: string | null; body: string } {
  const m = filled.match(/^Subject:[ \t]*(.*)\n+/i);
  return m ? { subject: m[1].trim(), body: filled.slice(m[0].length).trim() } : { subject: null, body: filled };
}

export const templateFor = (profile: Record<string, string | undefined>, key: TplKey) => (profile[key]?.trim() ? profile[key]! : DEFAULTS[key]);
