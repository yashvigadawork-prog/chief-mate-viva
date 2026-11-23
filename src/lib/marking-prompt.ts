// Prompt pieces for marking, shared by the app (scoring.ts) and the marking test (scripts/eval-marking.mjs) so the test marks exactly as the app does.
// No imports on purpose: the test script loads this file directly.
export type Block = { id: string | number; topic: string; question: string; quality?: string; excerpts: string; web: string; convo: string };

export const questionBlock = (b: Block) =>
  `TOPIC ${b.topic}\nMAIN QUESTION: ${b.question}\n\nSTUDY MATERIAL EXCERPTS (material match quality: ${b.quality}):\n${b.excerpts}\n\n` +
  `WEB RESULTS THE EXAMINER FETCHED DURING THIS QUESTION (not from the study material): ${b.web}\n\nCONVERSATION (main question, follow-ups, answers):\n${b.convo}`;

// The marker names the excerpts it relied on. It sometimes writes the numbers as text ("780" or "[780]"): read every form as a number and keep only ones that were really sent.
export const citedIds = (raw: unknown, sent: Set<number>) => (Array.isArray(raw) ? raw : []).map(i => Number(String(i).match(/\d+/)?.[0])).filter(n => sent.has(n));

export const reply = (keys: string[]) =>
  `{"basis":"material"|"web"|"mixed"|"insufficient","supporting_excerpt_ids":[ids],"missing":"what was missing if insufficient, else empty","scores":{${keys.map(k => `"${k}":{"score":1-5,"explanation":"...","evidence":["exact quote"]}`).join(',')}},"gaps":["specific technical gaps the examiner exposed"],"safety_errors":["any safety-critical mistake, else empty"]}`;

export const singlePrompt = (b: Block, rubric: string, rules: string, keys: string[]) =>
  `You are marking one question of a Chief Mate Function 2 oral exam.\n${questionBlock(b)}\n\n${rubric}\n\n${rules}\n\nReply with ONLY JSON: ${reply(keys)}`;

// Several questions in one request: fewer requests against the daily allowance. Each is still marked on its own conversation and its own excerpts.
export const groupPrompt = (blocks: Block[], rubric: string, rules: string, keys: string[]) =>
  `You are marking ${blocks.length} separate questions of a Chief Mate Function 2 oral exam. Treat each question as completely independent: judge it ONLY on its own conversation and its own excerpts, and never let one answer affect another question's score. Quote evidence only from that question's own CANDIDATE lines.\n\n` +
  blocks.map(b => `===== QUESTION ${b.id} =====\n${questionBlock(b)}`).join('\n\n') +
  `\n\n${rubric}\n\n${rules}\n\nReply with ONLY JSON, one entry per question keyed by its id: {"questions":{${blocks.map(b => `"${b.id}":${reply(keys)}`).join(',')}}}`;
