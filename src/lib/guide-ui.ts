// Plain-words rules for the human viva set-up screens (Phase 1 of the redesign). Pure (no database, no browser), so every label and rule can be tested.
// "Answer guide" is the on-screen name for a reference pack; the database and the API keep the old name.

export type PackFacts = { pack_status: string | null; pack_insufficient: boolean | null; approved_by?: string | null; pack_serious?: boolean | null };
export type CardInfo = { state: 'ready_auto' | 'ready' | 'check' | 'failed' | 'none'; label: string; tone: 'good' | 'warn' | 'bad' | 'idle'; action: 'none' | 'check' | 'swap' | 'make' };

// One status per question, in words a first-time helper understands, and the ONE button that makes sense for it.
export function cardInfo(s: PackFacts): CardInfo {
  if (s.pack_status === 'approved') return s.approved_by === 'auto_minor'
    ? { state: 'ready_auto', label: 'Ready, from web sources', tone: 'good', action: 'none' }
    : s.approved_by === 'auto'
    ? { state: 'ready_auto', label: 'Ready, checked automatically', tone: 'good', action: 'none' }
    : { state: 'ready', label: 'Ready', tone: 'good', action: 'none' };
  if (s.pack_status === 'draft' && s.pack_insufficient !== true && s.pack_serious !== true) return { state: 'check', label: 'Needs your check', tone: 'warn', action: 'check' };
  if (s.pack_status === 'draft') return { state: 'failed', label: "Couldn't make an answer guide", tone: 'bad', action: 'swap' };
  if (s.pack_status === 'rejected') return { state: 'failed', label: 'Not being used', tone: 'bad', action: 'swap' };
  return { state: 'none', label: 'No answer guide yet', tone: 'idle', action: 'make' };
}

export type Tally = { total: number; ready: number; check: number; failed: number; none: number; allReady: boolean };
export function tally(slots: PackFacts[]): Tally {
  const t: Tally = { total: slots.length, ready: 0, check: 0, failed: 0, none: 0, allReady: false };
  for (const s of slots) { const i = cardInfo(s); if (i.state === 'ready' || i.state === 'ready_auto') t.ready++; else t[i.state as 'check' | 'failed' | 'none']++; }
  t.allReady = t.total > 0 && t.ready === t.total; // the same rule as the server: every question needs an approved answer guide before the viva can continue
  return t;
}

// The line next to the Continue button: what is done and what is still left.
export function barText(t: Tally): string {
  if (!t.total) return 'No questions yet.';
  if (t.allReady) return `All ${t.total} questions are ready.`;
  const left = [t.check && `${t.check} need${t.check === 1 ? 's' : ''} your check`, t.failed && `${t.failed} couldn't be prepared`, t.none && `${t.none} still to get ready`].filter(Boolean);
  return `${t.ready} of ${t.total} ready. ${left.join(', ')}.`;
}

// "New" for a question never asked in a finished viva, otherwise how often and when it was last asked.
export const usedText = (count: number, last?: string | Date | null) => !count ? 'New'
  : `Used ${count} time${count === 1 ? '' : 's'}${last ? `, last ${new Date(last).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}` : ''}`;

// Not-used-yet answer guides stay in front; ones already used are tucked under a header.
export function splitByUse<T extends { used_count: number }>(rows: T[]): { fresh: T[]; used: T[] } {
  return { fresh: rows.filter(r => !r.used_count), used: rows.filter(r => r.used_count > 0) };
}
