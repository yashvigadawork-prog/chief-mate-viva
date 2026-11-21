// How far through the scoring the examiner is. Pure, so it can be tested. A step is one question or the overall scores.
export function reviewTally(savedQuestions: boolean[], overallSaved: boolean) {
  const questionsScored = savedQuestions.filter(Boolean).length;
  return { total: savedQuestions.length + 1, done: questionsScored + (overallSaved ? 1 : 0), questionsScored, questionsLeft: savedQuestions.length - questionsScored, overallSaved };
}
