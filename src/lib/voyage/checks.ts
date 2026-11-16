const GENERIC = /^(opportunity|job application|looking for work|application|second officer|seeking employment|job opportunity)\.?$/i;
// Stock phrases that make an application read like a template. ("I am writing to ..." is fine; Warren writes that way.)
const STOCK = /hope this (email|message) finds you|esteemed|passionate|thrilled|delighted|excited to|proven track record|well[- ]versed|leverag|highly motivated|team player|synerg|dynamic/i;
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
export const PLACEHOLDER = /\{[^}\n]{1,40}\}/;

// Checks run on every edit. The text comes from Warren's own template, so there is no fact check any more.
export const problems = (m: { subject?: string; body: string }, company: string) => {
  const p: string[] = []; if (/dear sir|dear madam|to whom it may concern/i.test(m.body)) p.push('Uses a generic greeting.');
  if (PLACEHOLDER.test(`${m.subject ?? ''}\n${m.body}`)) p.push('There is an unfilled {placeholder}. Replace or delete it before sending.');
  if (m.subject != null) { if (GENERIC.test(m.subject.trim()) || m.subject.trim().length < 12) p.push('The subject line is too generic.'); if (!/second officer|2nd officer|2\/o/i.test(m.subject)) p.push('The subject should mention Second Officer.'); }
  { const flat = (t: string) => t.toLowerCase().replace(/[-.]/g, ' '); if (!flat(m.body).includes(flat(company).split(/[ (/]/)[0]) && !/\byour\b/i.test(m.body)) p.push(`The message never mentions ${company} or speaks to them directly.`); }
  const stock = m.body.match(STOCK); if (stock) p.push(`Stock phrase: "${stock[0]}". Say it plainly or cut it.`);
  const n = words(m.body); if (n > 220) p.push(`${n} words. Aim for under 200.`);
  return p;
};
