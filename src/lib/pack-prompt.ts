// The prompt that writes a reference pack. Pure (no imports) so the app and the pack quality test use exactly the same text.
// Step 4 added ONE thing to the previous prompt: every item must also carry a "quote" copied word for word from a source it cites, which the app then verifies by string match.
export type PromptSrc = { id: string; label: string; text: string };

// quotes=false is EXACTLY the previous prompt (no quotes asked for). The quote version stays off until it has passed the real-pack test (AI_RULES.md rule 3).
export function packPrompt(qu: { text: string; topic_code: string; topic_title: string; notes?: string[] }, srcs: PromptSrc[], quotes = false) {
  const notes = (qu.notes ?? []).length ? `\nUNVERIFIED notes written by past candidates (never a source for facts, only hints for follow-ups):\n- ${(qu.notes as string[]).join('\n- ')}` : '';
  const Q = (id: string) => (quotes ? `,"quote":"exact words from ${id}"` : '');
  return `You are preparing a PRIVATE reference pack so a non-expert friend can examine a Chief Mate (Function 2, cargo handling and stowage) oral candidate.
QUESTION (exact wording): ${qu.text}
SYLLABUS TOPIC: ${qu.topic_code} ${qu.topic_title}

SOURCES (the ONLY allowed basis for facts):
${srcs.map(s => `[${s.id}] ${s.label}\n${s.text}`).join('\n\n') || '(none)'}${notes}

Rules: use ONLY the sources above for every fact. Cite source ids in "src" for every item.${quotes ? ' For every item also give "quote": a passage of 8 to 40 words copied EXACTLY, word for word, from ONE of the sources you cite for that item (never paraphrased, never from your own memory).' : ''} Do not use your own memory for technical facts, numbers, regulation or code references. If the sources do not support something, leave it out; if they support almost nothing, set "insufficient": true and return few or no items. Write plainly so a non-expert can follow. Follow-ups must test a specific essential point (list its index in "targets", 0-based).
Reply with ONLY JSON:
{"insufficient":false,"model_answer":[{"text":"...","src":["M1"]${Q('M1')}}],"essential_points":[{"text":"...","src":["M1"]${Q('M1')}}],"regulations":[{"text":"regulation/code/convention and what it requires","src":["M2"]${Q('M2')}}],"technical_details":[{"text":"...","src":["M1"]${Q('M1')}}],"common_mistakes":[{"text":"...","src":["M1"]${Q('M1')}}],"follow_ups":[{"text":"...","targets":[0]}],"marking_guidance":{"technical":"what earns each score for technical accuracy and code citing","judgement":"what earns each score for practical judgement","safety":"what earns each score for safety and risk recognition"},"performance_indicators":["..."]}`;
}
