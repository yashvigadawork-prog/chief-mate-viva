// How many good answer guides the daily job should have made by the end of today. Pure, so the carry-over rule can be tested.
// base per day; if the job ran yesterday and fell short, today also makes up the shortfall, never more than `cap` in a day. A day the job did not run is not a shortfall (so the first day is not doubled).
export const dailyTarget = (base: number, yesterday: { attempts: number; good: number } | null, cap = base * 2) =>
  Math.min(cap, base + (yesterday && yesterday.attempts > 0 ? Math.max(0, base - yesterday.good) : 0));
