// The getting-started checklist. No imports on purpose: the API, the Today page and the Guide page all use it.
// auto = ticks itself from real records. Manual items are ticked by Warren and remembered.
export type Item = { id: string; label: string; hint: string; href: string; auto: boolean; optional?: boolean };

export const ITEMS: Item[] = [
  { id: 'cv', label: 'Upload your CV', hint: 'The same file is attached to every email.', href: '/voyage/setup#cv', auto: true },
  { id: 'gmail', label: 'Connect Gmail', hint: 'Emails are sent from your own Gmail.', href: '/voyage/setup#gmail', auto: true },
  { id: 'prefs', label: 'Set your job preferences', hint: 'Pay, contract, areas and places to avoid.', href: '/voyage/setup#preferences', auto: true },
  { id: 'templates', label: 'Read and edit your message templates', hint: 'Tick this when the wording is how you want it.', href: '/voyage/setup#templates', auto: false },
  { id: 'hunter', label: 'Add a Hunter key', hint: 'Finds and checks email addresses.', href: '/voyage/setup#services', auto: true, optional: true },
  { id: 'research', label: 'Research a company', hint: 'Open a company and press Research.', href: '/voyage/companies', auto: true },
  { id: 'contact', label: 'Find a contact', hint: 'A person with an email at a company.', href: '/voyage/companies', auto: true },
  { id: 'sent', label: 'Send your first email', hint: 'You review it and press Send yourself.', href: '/voyage/companies', auto: true },
  { id: 'guide', label: 'Read the How to use guide', hint: 'Tick this once you have read it.', href: '/voyage/guide', auto: false },
];

export type Row = Item & { done: boolean };
export function progress(auto: Record<string, boolean>, manual: string[]) {
  const rows: Row[] = ITEMS.map(i => ({ ...i, done: i.auto ? !!auto[i.id] : manual.includes(i.id) }));
  const required = rows.filter(r => !r.optional);
  return { rows, done: required.filter(r => r.done).length, total: required.length, allDone: required.every(r => r.done) };
}
// Shown on Today until every required item is done. "Show again" keeps it visible after that.
export const visible = (allDone: boolean, forceShow: boolean) => !allDone || forceShow;

// Company tasks open a specific company (chosen by the API), at the step where the work is done. Falls back to the list.
export type Targets = Partial<Record<'research' | 'contact' | 'sent', number | null>>;
const COMPANY_STEP = { research: '#fit', contact: '#people', sent: '#outreach' } as const;
export const hrefFor = (i: Item, t: Targets = {}) => { const k = i.id as keyof typeof COMPANY_STEP; return COMPANY_STEP[k] && t[k] ? `/voyage/companies/${t[k]}${COMPANY_STEP[k]}` : i.href; };
