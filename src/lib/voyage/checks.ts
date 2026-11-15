const GENERIC = /^(opportunity|job application|looking for work|application|second officer|seeking employment|job opportunity)\.?$/i;
// Stock phrases that make an application read like a template. ("I am writing to ..." is fine; Warren writes that way.)
const STOCK = /hope this (email|message) finds you|esteemed|passionate|thrilled|delighted|excited to|proven track record|well[- ]versed|leverag|highly motivated|team player|synerg|dynamic/i;
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

// Checks run on every edit. `facts` is Warren's confirmed fact list; any number in the message must appear in it.
export const problems = (m: { subject?: string; body: string }, company: string, facts?: string) => {
  const p: string[] = []; if (/dear sir|dear madam|to whom it may concern/i.test(m.body)) p.push('Uses a generic greeting.');
  if (m.subject != null) { if (GENERIC.test(m.subject.trim()) || m.subject.trim().length < 12) p.push('The subject line is too generic.'); if (!/second officer|2nd officer|2\/o/i.test(m.subject)) p.push('The subject should mention Second Officer.'); }
  { const flat = (t: string) => t.toLowerCase().replace(/[-.]/g, ' '); if (!flat(m.body).includes(flat(company).split(/[ (/]/)[0]) && !/\byour\b/i.test(m.body)) p.push(`The message never mentions ${company} or speaks to them directly.`); }
  const stock = m.body.match(STOCK); if (stock) p.push(`Stock phrase: "${stock[0]}". Say it plainly or cut it.`);
  const n = words(m.body); if (n > 150) p.push(`${n} words. Aim for under 120.`);
  if (facts) { // whole numbers must match, so "8 years" is caught even though "8" appears inside "29,990"
    const known = new Set((facts.match(/\d[\d,.+]*/g) ?? []).map(x => x.replace(/[.,+]+$/, '')));
    const free = m.body.split(/\n\s*(?:Yours sincerely|Kind regards|Regards)/i)[0].replace(/\b[123](?:\/O|nd|rd|st)\b/gi, '').replace(/^\s*\d+[.)]\s/gm, '');
    const bad = [...new Set((free.match(/\d[\d,.+]*/g) ?? []).map(x => x.replace(/[.,+]+$/, '')))].filter(x => !known.has(x));
    if (bad.length) p.push(`Check these numbers, they are not in your fact list: ${bad.join(', ')}.`); }
  return p;
};
