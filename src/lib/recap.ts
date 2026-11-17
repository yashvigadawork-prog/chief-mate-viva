// What the examiner is told after the voice connection is rebuilt. No imports on purpose: the browser uses it and the tests run it.
export type RLine = { role: 'examiner' | 'candidate'; text: string };
export type RState = { asked: number; total: number; current?: { ord: number; text: string; topic: string; excerpts: { source: string; text: string }[] } | null };

// The examiner said "move on" / "next" (and did not ask a question). Used by the stall watchdog and by the recap.
export const MOVE_ON = /\b(move on|moving on|next|let'?s continue|let us (continue|go on))\b/i;
export const saidMoveOn = (text: string) => MOVE_ON.test(text) && !/\?\s*$/.test(text.trim());

// Is the examiner supposed to stay quiet because it is the candidate's turn to speak?
// True when the last thing said was the examiner asking something. Then the recap is added silently and the examiner answers when the candidate speaks.
export const waitingForCandidate = (lines: RLine[]) => { const l = lines[lines.length - 1]; return !!l && l.role === 'examiner' && !saidMoveOn(l.text); };

// Nothing at all has been said anywhere: this is a fresh start, not a reconnect.
export const isFreshStart = (lines: RLine[], hasSavedTurns: boolean) => !lines.length && !hasSavedTurns;

export function recap(lines: RLine[], st: RState) {
  const said = lines.map(l => `${l.role === 'examiner' ? 'EXAMINER' : 'CANDIDATE'}: ${l.text}`).join('\n').slice(-12000);
  const cur = st.current; const last = lines[lines.length - 1];
  const where = cur ? `You are on main question ${cur.ord} of ${st.total}: "${cur.text}" (topic ${cur.topic}). Study-material excerpts to judge it against:\n${cur.excerpts.map(e => `- [${e.source}] ${e.text}`).join('\n')}\n` : 'No main question has been asked yet.\n';
  const todo = !last ? 'Ask the first main question by calling next_question.'
    : waitingForCandidate(lines) ? 'Your last line was addressed to the candidate. Say nothing until they speak, then carry on from their answer.'
    : last.role === 'candidate' ? 'The candidate has just spoken. Respond to what they said, as you would have.'
    : 'You had told the candidate to move on. Call next_question now and ask the new question.';
  return `[[SYSTEM]] RESUME. The voice connection was rebuilt. The exam is ALREADY IN PROGRESS. Do not greet again, do not restart, never say "let us begin" or "first question". ${st.asked} of ${st.total} main questions have been asked.\n${where}Transcript so far:\n${said}\n${todo} Never ask a main question that was already asked.`;
}
