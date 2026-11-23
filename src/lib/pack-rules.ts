// Rules about reference packs that need no database or model, so they can be tested.
// Step 4 of the fast-start work: every item carries a quote copied from its source, and these checks decide whether a pack is clean. They never approve anything by themselves
// (Step 5 does, behind a setting); they only say what is wrong, in words a person can act on.
import { expandAcronyms } from './glossary.ts';

export type PackLike = { insufficient: boolean };
export type SrcLike = { id: string; kind: 'material' | 'web' };
export type Src = SrcLike & { label: string; text: string };

// A pack that came back "insufficient" is worth ONE more try, with a web result added, but only if no web result was used the first time:
// otherwise the second try would see exactly the same sources and spend a Google request for nothing.
export const shouldRetryWithWeb = (pack: PackLike, srcs: SrcLike[]) => pack.insufficient && !srcs.some(s => s.kind === 'web');

// ---- text helpers (the same normalisation marking uses for evidence quotes)
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
// A quote counts only if it really appears in the source, word for word (ignoring case, punctuation and spacing), and is long enough to mean something.
export const quoteInText = (quote: string, text: string) => { const n = norm(quote); return n.length >= 8 && norm(text).includes(n); };

const STOP = new Set('what when which will does that this with from have about your into than then them they were been being their there these those would could should shall also only some such more most other over under between during after before while where'.split(' '));
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, '');
// The question's own words, acronyms spelled out, lightly stemmed ("hatches" and "hatch" match).
export const keyTerms = (question: string) => [...new Set(norm(expandAcronyms(question).text).split(' ').filter(w => w.length >= 3 && !STOP.has(w)).map(stem))];
const termHits = (terms: string[], text: string) => { const have = new Set(norm(text).split(' ').map(stem)); return terms.filter(t => have.has(t)).length; };
// Do the excerpts really cover the question? At least one must contain min(2, number of key words) of the question's key words.
export const coversQuestion = (question: string, texts: string[]) => { const terms = keyTerms(question), need = Math.min(2, terms.length); return !need || texts.some(t => termHits(terms, t) >= need); };
// Search the web BEFORE the exam for this question? Yes unless the study material matched strongly AND really covers it. Then the examiner and the marker both start from a checked fact.
export const needsSearchAhead = (quality: string | null | undefined, question: string, texts: string[]) => quality !== 'strong' || !coversQuestion(question, texts);
const numbersIn = (s: string) => new Set((s.match(/\d+(?:[.,]\d+)?/g) ?? []).map(n => n.replace(/,/g, '')));

// ---- building a pack from the model's reply
export type Item = { text: string; src: string[]; quote: string; quote_ok: boolean };
export const LISTS = ['model_answer', 'essential_points', 'regulations', 'technical_details', 'common_mistakes'] as const;

// Items without a valid source are removed (as before). Each kept item records its quote and whether the quote really appears in a cited source (the model is never trusted on that).
// Follow-ups point at essential points by their POSITION in the model's reply; that position is mapped to the final id, so removing an item cannot make a follow-up test the wrong point.
export function assemblePack(j: any, srcs: Src[], qu: { text: string; topic_code: string; topic_title: string }, quotes = false) {
  const byId = new Map(srcs.map(s => [s.id, s]));
  const item = (x: any): Item | null => {
    const text = String(x?.text ?? '').trim(), src: string[] = (x?.src ?? []).filter((s: string) => byId.has(s));
    if (!text || !src.length) return null;
    if (!quotes) return { text, src } as Item; // quotes off: the same shape as before
    const quote = String(x?.quote ?? '').trim().slice(0, 500);
    return { text, src, quote, quote_ok: src.some(id => quoteInText(quote, byId.get(id)!.text)) };
  };
  const clean = (arr: any[]) => (arr ?? []).map(item).filter((x): x is Item => !!x);
  const idByPosition = new Map<number, string>(); const essential: (Item & { id: string })[] = [];
  (j?.essential_points ?? []).forEach((x: any, pos: number) => { const it = item(x); if (it) { const id = `p${essential.length + 1}`; essential.push({ id, ...it }); idByPosition.set(pos, id); } });
  return {
    insufficient: !!j?.insufficient || essential.length < 2,
    model_answer: clean(j?.model_answer), essential_points: essential, regulations: clean(j?.regulations),
    technical_details: clean(j?.technical_details), common_mistakes: clean(j?.common_mistakes),
    follow_ups: (j?.follow_ups ?? []).map((f: any, i: number) => ({ id: `f${i + 1}`, text: String(f?.text ?? '').trim(), targets: (f?.targets ?? []).map((t: number) => idByPosition.get(t)).filter(Boolean) })).filter((f: any) => f.text && f.targets.length),
    marking_guidance: j?.marking_guidance ?? {}, performance_indicators: (j?.performance_indicators ?? []).map(String),
    question: qu.text, topic: `${qu.topic_code} ${qu.topic_title}`,
  };
}
export type AssembledPack = ReturnType<typeof assemblePack>;

// ---- the checks
// serious = at least one reason that makes the pack untrustworthy (the sources are thin, items are not backed by their source, the whole pack is off-topic). A pack with only minor reasons
// (it leans on a web result, or one point is loosely related) is usable and is approved automatically with a label; a serious one is swapped out for another question.
export type Check = { ok: boolean; serious?: boolean; reasons: string[]; items: number; verified: number };
// ok = nothing to flag. Every reason is a plain sentence saying what is wrong and how many items it affects.
export function checkPack(pack: AssembledPack, srcs: Src[]): Check {
  const byId = new Map(srcs.map(s => [s.id, s])), reasons: string[] = [];
  let serious = false; const flag = (why: string, isSerious: boolean) => { reasons.push(why); serious ||= isSerious; };
  const all = LISTS.flatMap(k => pack[k] as Item[]);
  const textOf = (it: Item) => it.src.map(id => byId.get(id)?.text ?? '').join(' ');
  if (pack.insufficient) flag('The sources do not support enough for a trustworthy pack.', true);
  if (pack.essential_points.length < 3) flag(`Only ${pack.essential_points.length} essential point${pack.essential_points.length === 1 ? '' : 's'} (at least 3 are needed).`, true);
  if (!pack.model_answer.length) flag('There is no model answer.', true);
  const noQuote = all.filter(it => !it.quote_ok).length;
  if (noQuote) flag(`${noQuote} of ${all.length} items have no quote that appears word for word in the source they cite.`, true);
  const webOnly = all.filter(it => it.src.every(id => byId.get(id)?.kind === 'web')).length;
  if (webOnly) flag(`${webOnly} item${webOnly === 1 ? ' relies' : 's rely'} only on a web result, not your study material.`, false);
  const badNum = all.filter(it => { const have = numbersIn(textOf(it)); return [...numbersIn(it.text)].some(n => !have.has(n)); }).length;
  if (badNum) flag(`${badNum} item${badNum === 1 ? ' contains' : 's contain'} a number that is not in the source ${badNum === 1 ? 'it cites' : 'they cite'}.`, true);
  // Relevance, in two levels so a tangential-but-sourced point is not flagged: every essential point must share at least one key word with a source it cites,
  // and somewhere in the pack a cited source must cover at least two of the question's key words (otherwise the whole pack is about something else).
  const terms = keyTerms(pack.question), need = Math.min(2, terms.length);
  if (need) {
    const hits = (it: Item) => Math.max(0, ...it.src.map(id => termHits(terms, byId.get(id)?.text ?? '')));
    const best = Math.max(0, ...pack.essential_points.map(hits));
    const unrelated = best < need ? pack.essential_points.length : pack.essential_points.filter(it => hits(it) < 1).length;
    if (unrelated) flag(`${unrelated} essential point${unrelated === 1 ? ' cites a source that does' : 's cite sources that do'} not mention the question's key words.`, best < need); // the whole pack is about something else = serious; one loosely related point = minor
  }
  return { ok: reasons.length === 0, serious, reasons, items: all.length, verified: all.length - noQuote };
}
