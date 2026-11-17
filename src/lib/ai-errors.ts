// Plain-English reasons for a failed Gemini call. No imports on purpose: used by the server wrapper and by the tests.
// Temporary overload, worth a short wait and another try (a quota or bad-key error is not).
export const isBusy = (msg: string) => /\b503\b|UNAVAILABLE|high demand|overloaded/i.test(msg);

export const isQuota = (msg: string) => /\b429\b|RESOURCE_EXHAUSTED|exceeded your current quota/i.test(msg);
// Plain-English reason for the person using the app. The technical detail stays in the usage log.
export function explain(msgs: string[]) {
  const busy = msgs.filter(isBusy).length, quota = msgs.filter(isQuota).length;
  if (msgs.length && busy === msgs.length) return "Google's AI model is overloaded right now. This is temporary and is not a quota problem. Wait a few minutes and try again.";
  if (msgs.length && quota === msgs.length) return 'The Gemini daily limit is used up on every key. It resets at about 1:30 pm IST. Try again then, or turn on billing in Google AI Studio.';
  if (msgs.length && busy + quota === msgs.length) return `Google's AI model is overloaded right now, and ${quota === 1 ? 'one key has' : `${quota} keys have`} also used up the daily limit. Wait a few minutes and try again. The daily limit resets at about 1:30 pm IST.`;
  return 'All Gemini keys failed. ' + msgs.map((m, i) => `key ${i + 1}: ${m.slice(0, 160)}`).join(' | ');
}

