// Prompt pieces for marking, shared by the app (scoring.ts) and the marking test (scripts/eval-marking.mjs) so the test marks exactly as the app does.
// No imports on purpose: the test script loads this file directly.
export type Block = { id: string | number; topic: string; question: string; quality?: string; excerpts: string; web: string; convo: string };

export const questionBlock = (b: Block) =>
  `TOPIC ${b.topic}\nMAIN QUESTION: ${b.question}\n\nSTUDY MATERIAL EXCERPTS (material match quality: ${b.quality}):\n${b.excerpts}\n\n` +
  `WEB RESULTS THE EXAMINER FETCHED DURING THIS QUESTION (not from the study material): ${b.web}\n\nCONVERSATION (main question, follow-ups, answers):\n${b.convo}`;

// The marker names the excerpts it relied on. It sometimes writes the numbers as text ("780" or "[780]"): read every form as a number and keep only ones that were really sent.
export const citedIds = (raw: unknown, sent: Set<number>) => (Array.isArray(raw) ? raw : []).map(i => Number(String(i).match(/\d+/)?.[0])).filter(n => sent.has(n));

export const reply = (keys: string[]) =>
  `{"basis":"material"|"web"|"mixed"|"insufficient","asked_planned":true|false,"supporting_excerpt_ids":[ids],"missing":"what was missing if insufficient, else empty","scores":{${keys.map(k => `"${k}":{"score":1-5,"explanation":"...","evidence":["exact quote"]}`).join(',')}},"gaps":["specific technical gaps the examiner exposed"],"safety_errors":["any safety-critical mistake, else empty"],"model_answer":"what a strong spoken answer to the MAIN question says, 4-8 sentences, built ONLY from the excerpts or web results; empty string if they do not cover it","essential_points":[{"text":"one point a good answer must make, from the excerpts or web results","shown":true|false,"evidence":"if shown, the candidate's words that make it, copied EXACTLY; else empty"}],"references":["only a regulation, code or document that directly supports the model answer and is named in the excerpts or web results; empty if none"]}`;

export const singlePrompt = (b: Block, rubric: string, rules: string, keys: string[]) =>
  `You are marking one question of a Chief Mate Function 2 oral exam.\n${questionBlock(b)}\n\n${rubric}\n\n${rules}\n\nReply with ONLY JSON: ${reply(keys)}`;

// Several questions in one request: fewer requests against the daily allowance. Each is still marked on its own conversation and its own excerpts.
export const groupPrompt = (blocks: Block[], rubric: string, rules: string, keys: string[]) =>
  `You are marking ${blocks.length} separate questions of a Chief Mate Function 2 oral exam. Treat each question as completely independent: judge it ONLY on its own conversation and its own excerpts, and never let one answer affect another question's score. Quote evidence only from that question's own CANDIDATE lines.\n\n` +
  blocks.map(b => `===== QUESTION ${b.id} =====\n${questionBlock(b)}`).join('\n\n') +
  `\n\n${rubric}\n\n${rules}\n\nReply with ONLY JSON, one entry per question keyed by its id: {"questions":{${blocks.map(b => `"${b.id}":${reply(keys)}`).join(',')}}}`;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
// An evidence quote only counts if it really appears in what the candidate said.
export const quoteOk = (quote: string, answer: string) => { const n = norm(quote); return n.length >= 8 && norm(answer).includes(n); };

// The review-only "model answer". A point is only ticked "shown" if the marker's quote really is in the candidate's answer; otherwise it shows as not shown.
export const guideOf = (j: any, answer: string) => {
  const text = typeof j?.model_answer === 'string' ? j.model_answer.trim() : '';
  if (!text || j?.basis === 'insufficient') return null;
  const pts = (Array.isArray(j.essential_points) ? j.essential_points : []).filter((x: any) => typeof x?.text === 'string' && x.text.trim())
    .map((x: any) => { const ok = x.shown === true && typeof x.evidence === 'string' && quoteOk(x.evidence, answer); return { text: x.text.trim(), shown: ok, ...(ok ? { evidence: x.evidence.trim() } : {}) }; });
  return { model_answer: text, essential_points: pts, references: (Array.isArray(j.references) ? j.references : []).filter((x: any) => typeof x === 'string' && x.trim()) };
};
