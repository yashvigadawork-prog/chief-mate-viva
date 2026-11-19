// Plain-English reasons for a failed Gemini call. No imports on purpose: used by the server wrapper and by the tests.
// Temporary overload, worth a short wait and another try (a quota or bad-key error is not).
export const isBusy = (msg: string) => /\b50[34]\b|UNAVAILABLE|DEADLINE_EXCEEDED|high demand|overloaded|timed? ?out|aborted/i.test(msg);

export const isQuota = (msg: string) => /\b429\b|RESOURCE_EXHAUSTED|exceeded your current quota/i.test(msg);
// Google says which limit was hit inside the 429 body (quotaId ...PerDay... or ...PerMinute...). Do not guess it.
const kind = (msgs: string[]) => msgs.some(m => /PerDay/i.test(m)) ? 'day' : msgs.some(m => /PerMinute/i.test(m)) ? 'minute' : 'unknown';
const LIMIT = { day: 'the daily limit is used up (it resets at about 1:30 pm IST)', minute: 'a per-minute limit was hit, so wait about a minute', unknown: 'a Google limit was hit (Google did not say whether it is per-minute or daily; if it keeps happening after a few minutes, the daily limit, which resets at about 1:30 pm IST, is the likely cause)' };

// Plain-English reason for the person using the app. The technical detail stays in the usage log.
export function explain(msgs: string[]) {
  const busy = msgs.filter(isBusy).length, quota = msgs.filter(isQuota).length, k = kind(msgs.filter(isQuota));
  if (msgs.length && busy === msgs.length) return "Google's AI model is overloaded right now. This is temporary and is not a quota problem. Wait a few minutes and try again.";
  if (msgs.length && quota === msgs.length) return `Google refused every key: ${LIMIT[k]}. Try again later, or turn on billing in Google AI Studio.`;
  if (msgs.length && busy + quota === msgs.length) return `Google's AI model is overloaded right now, and ${quota === 1 ? 'one key' : `${quota} keys`} also got a limit error: ${LIMIT[k]}.`;
  return 'All Gemini keys failed. ' + msgs.map((m, i) => `key ${i + 1}: ${m.slice(0, 160)}`).join(' | ');
}

// ---- shared pauses (used by ai.ts; kept pure so they can be tested) ----
// How long Google asked us to wait, from the 429 body (retryDelay "16133s"). 0 if it did not say.
export const retryDelayMs = (msg: string) => { try { const d = (JSON.parse(msg).error?.details ?? []).find((x: any) => x.retryDelay)?.retryDelay; return d ? parseFloat(d) * 1000 : 0; } catch { return 0; } };
// Wait after the 1st, 2nd, 3rd... "overloaded" answer in a row: 2, 4, 8, then 15 minutes. One attempt per wait, so a busy model costs almost no quota.
export const backoffMs = (level: number) => Math.min(120_000 * 2 ** Math.max(0, level), 900_000);
// Google's daily request limits reset at midnight Pacific time.
export function nextPacificMidnight(now = Date.now()) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(now));
  const g = (t: string) => Number(p.find(x => x.type === t)!.value);
  return now + (86400 - ((g('hour') % 24) * 3600 + g('minute') * 60 + g('second'))) * 1000; // some engines print midnight as hour 24
}
export const lastPacificMidnight = (now = Date.now()) => nextPacificMidnight(now) - 86_400_000;
// "14:10" in Indian time, for messages.
export const istTime = (t: number) => new Date(t).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });

// The order in which generate() tries things: the main model on the free keys, then on the paid key, then the fallback model on the free keys, then on the paid key.
// Each lane has its own pause, so an overloaded free tier never stops the paid key.
export type Lane = { model: string; paid: boolean };
export const lanesFor = (model: string, fallback: string, hasPaid: boolean): Lane[] => {
  const one = (m: string): Lane[] => [{ model: m, paid: false }, ...(hasPaid ? [{ model: m, paid: true }] : [])];
  return [...one(model), ...(fallback && fallback !== model ? one(fallback) : [])];
};
export const pauseKey = (l: Lane) => `pause:${l.model}${l.paid ? ':paid' : ''}`;
