// Sorts every logged AI request into exactly ONE purpose and exactly ONE outcome, so the totals on the AI usage page always add up.
// Pure on purpose (no database): the route reads rows, this decides what they mean, the tests check it.
import { isBusy, isQuota } from './ai-errors.ts';

export type Outcome = 'worked' | 'overloaded' | 'daily' | 'minute' | 'not_allowed' | 'refused' | 'error';
export type Bucket = 'worked' | 'overloaded' | 'refused' | 'error';

export const OUTCOME_LABEL: Record<Outcome, string> = {
  worked: 'Worked', overloaded: 'Overloaded', daily: 'Refused: daily limit', minute: 'Refused: per-minute limit',
  not_allowed: 'Refused: not allowed', refused: 'Refused: type not recorded', error: 'Other error',
};
export const bucketOf = (o: Outcome): Bucket => (o === 'worked' || o === 'overloaded' || o === 'error' ? o : 'refused');
// Google counts every request it receives toward the day, except a refusal (429).
export const countsTowardLimit = (o: Outcome) => bucketOf(o) !== 'refused';

export type Row = { at?: string | Date; task: string; model?: string | null; key_no?: number | null; ok: boolean; error?: string | null; note?: string | null; input?: number | null; thinking?: number | null; output?: number | null; ms?: number | null };

export function outcomeOf(r: Pick<Row, 'ok' | 'error' | 'note' | 'task'>): Outcome {
  if (r.ok) return 'worked';
  const e = `${r.error ?? ''} ${r.note ?? ''}`;
  if (isQuota(e)) return /PerDay/i.test(e) ? 'daily' : /PerMinute/i.test(e) ? 'minute' : /search$/.test(r.task) ? 'not_allowed' : 'refused'; // free keys cannot use Google's search tool at all
  if (isBusy(e)) return 'overloaded';
  return 'error';
}

// Purpose labels, in display order. Live voice is separate: it has its own model and quota.
const P: [string, string][] = [
  ['exam_score_question', 'Marking a question'], ['exam_score_session', 'Marking the session summary'], ['hl_pack', 'Human viva pack'], ['hl_suggest', 'Human viva helper'],
  ['exam_search', 'Exam web fact-check'], ['voyage_research', 'VOYAGE research and discovery'], ['voyage_discover', 'VOYAGE research and discovery'], ['voyage_line', 'VOYAGE drafting lines'], ['voyage_search', 'VOYAGE search'],
];
export const LIVE_TASK = 'live_exam';
export const purposeLabel = (task: string) => (task === LIVE_TASK ? 'Live voice' : P.find(p => p[0] === task)?.[1] ?? task);
export const PURPOSE_ORDER = [...new Set(P.map(p => p[1]))];
export const tasksFor = (label: string) => (label === 'Live voice' ? [LIVE_TASK] : P.filter(p => p[1] === label).map(p => p[0]));

export type PurposeRow = { label: string; worked: number; overloaded: number; refused: number; error: number; total: number; tokensIn: number; tokensOut: number };
export function summarize(rows: Row[]) {
  const by = new Map<string, PurposeRow>(); const live = { sessions: 0, tokensIn: 0 };
  for (const r of rows) {
    if (r.task === LIVE_TASK) { live.sessions++; live.tokensIn += r.input ?? 0; continue; }
    const label = purposeLabel(r.task);
    const p = by.get(label) ?? { label, worked: 0, overloaded: 0, refused: 0, error: 0, total: 0, tokensIn: 0, tokensOut: 0 };
    p[bucketOf(outcomeOf(r))]++; p.total++; p.tokensIn += r.input ?? 0; p.tokensOut += (r.thinking ?? 0) + (r.output ?? 0);
    by.set(label, p);
  }
  const order = (l: string) => { const i = PURPOSE_ORDER.indexOf(l); return i < 0 ? 99 : i; };
  return { purposes: [...by.values()].sort((a, b) => order(a.label) - order(b.label) || a.label.localeCompare(b.label)), live };
}
