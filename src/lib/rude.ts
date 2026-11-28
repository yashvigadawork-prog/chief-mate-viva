// Lines for when tone_check says the examiner must be rude. About the QUALITY OF THE ANSWER only: no swearing, nothing about the person.
// No imports on purpose: the tool route uses it and the tests run it.
export const RUDE = {
  wrong: ['That is incorrect.', 'Where did you get that from?', 'No. Think again before you speak.', 'Wrong. Completely wrong. Did you even revise this?', 'No. That is nonsense. Say something that is actually true.'],
  vague: ['I asked for a fact, not an opinion.', 'Maybe is not an answer a Chief Mate can give.', 'Be specific. Numbers, rules, steps.', 'Maybe, maybe. A Chief Mate who says maybe gets the ship in trouble.', 'That is vague rubbish. Numbers, rules, steps. Now.'],
  rambling: ['Get to the point.', 'I did not ask for a lecture. Answer the question.', 'You are talking a lot and saying very little.', 'Stop. You are wasting my time with all this talk.'],
  blank: ['You should know this at your level.', 'This is basic. I expected more.', 'That is not the standard I expect from a candidate.', 'Nothing? At this level, you have nothing?', 'This is basic. It is embarrassing that you cannot answer it.'],
  partial: ['You are circling the answer. Hit it.', 'Half an answer is half a mark.', 'I am still waiting for the actual answer.', 'Half an answer. In a real exam, you fail on half an answer.', 'Is that all you have? I have heard better from a first-trip cadet.'],
};
export const KINDS = Object.keys(RUDE) as (keyof typeof RUDE)[];
const ALL = Object.values(RUDE).flat();
// One line for this reply, from the group that fits what went wrong (any group if unknown). Never one already used in this exam; where possible not one from the last
// vivas either. Only when every line in the group is used up does it reuse one.
export const pickRude = (kind: unknown, usedNow: string[], usedRecent: string[], rnd: () => number = Math.random) => {
  const pool: string[] = (KINDS as string[]).includes(kind as string) ? RUDE[kind as keyof typeof RUDE] : ALL;
  const fresh = pool.filter(l => !usedNow.includes(l)), best = fresh.filter(l => !usedRecent.includes(l));
  const from = best.length ? best : fresh.length ? fresh : pool;
  return from[Math.floor(rnd() * from.length)];
};
