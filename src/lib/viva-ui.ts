// Plain-words rules for the human viva screens that run during the viva (Phase 2 of the redesign). Pure (no browser, no database), so they can be tested.

export type Primary = { action: string; label: string; extra?: { ord: number } } | null;

// The ONE big button for each moment of the viva. `nextOrd` = the lowest question not asked yet (null when every question has been asked).
export function primaryFor(phase: string, o: { nextOrd: number | null; allAsked: boolean }): Primary {
  switch (phase) {
    case 'ready': return o.nextOrd ? { action: 'question_start', label: `Ask question ${o.nextOrd}`, extra: { ord: o.nextOrd } } : null;
    case 'asking': case 'followup_asking': return { action: 'answer_start', label: 'Candidate starts answering' };
    case 'answering': case 'followup_answering': return { action: 'answer_end', label: 'Candidate finished answering' };
    case 'between': return { action: 'next', label: o.allAsked ? 'Finish the questions' : 'Next question' };
    default: return null;
  }
}

// What is still missing before recording can start, in words.
export function startBlockers(o: { examiner: boolean; candidate: boolean; micOn: boolean }): string[] {
  return [!o.examiner && 'the examiner to agree', !o.candidate && 'the candidate to agree', !o.micOn && 'the microphone'].filter(Boolean) as string[];
}
export const blockersText = (b: string[]) => b.length ? `Still needed: ${b.length > 1 ? b.slice(0, -1).join(', ') + ' and ' + b[b.length - 1] : b[0]}.` : 'Everything is ready.';

export const recLabel = (recording: string) => ({ on: 'Recording', paused: 'Recording paused', stopped: 'Recording stopped' } as Record<string, string>)[recording] ?? 'Not recording';

export const PHASE_TEXT: Record<string, string> = { ready: 'Press the big button to ask the next question, or choose a different one below.', asking: 'Read the question out. Then press the button when the candidate starts to answer.', answering: 'The candidate is answering. Tick the points they make.', between: 'The answer is finished. Ask a follow-up, or go to the next question.', followup_asking: 'Ask the follow-up. Then press the button when the candidate starts to answer.', followup_answering: 'The candidate is answering the follow-up.' };

// "12:30 of 25 min": how far into the viva the recording is.
export const mmss = (ms: number) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
export const timeText = (ms: number, durationMin?: number) => durationMin ? `${mmss(ms)} of ${durationMin} min` : mmss(ms);
