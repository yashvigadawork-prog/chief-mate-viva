// The exam is paced by the clock, not the question count: the examiner may not leave a question after less than MIN_Q_SEC while there is still time (before this, 25-minute vivas ended in 5 to 10 minutes).
// No imports on purpose: the tests run it.
export const MIN_Q_SEC = 120;   // least time on one question
export const TAIL_SEC = 150;    // inside the last 2.5 minutes the examiner may move on or finish whenever it likes
// shortcut: one flat minimum for every question; make it depend on the topic if some deserve longer.
export const tooSoon = (secsOnQuestion: number | null, secsLeft: number) => secsOnQuestion !== null && secsOnQuestion < MIN_Q_SEC && secsLeft > TAIL_SEC;

// The examiner may leave early only if the candidate really is stuck, judged from the saved transcript:
//  - the examiner has asked the question and at least one follow-up (2+ lines since the question opened),
//  - and the candidate's latest reply is very short (8 words or fewer), or a short reply (25 or fewer) saying they do not know, or they have said nothing for SILENT_SEC since the examiner last spoke.
// A long answer never counts, even if it admits not knowing one detail.
// shortcut: judged on the latest saved candidate turn only; a turn not saved yet (they are sent in batches) just means the normal hold applies.
export const SILENT_SEC = 20;
const DONT_KNOW = /\b(don'?t know|do not know|no idea|not sure|no clue|can'?t recall|cannot recall|can'?t remember|forgot|unsure|i pass)\b/i;
export const stuck = (latest: string | null, examinerLines: number, secsSinceExaminer: number | null) => {
  if (examinerLines < 2) return false;
  if (latest === null) return (secsSinceExaminer ?? 0) >= SILENT_SEC;
  const words = latest.trim().split(/\s+/).length;
  return words <= 8 || (words <= 25 && DONT_KNOW.test(latest));
};
