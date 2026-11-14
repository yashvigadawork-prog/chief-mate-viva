// Topic mastery rules. Pure functions so they can be tested without a database.
export type Status = 'Weak' | 'Improving' | 'Strong' | 'Not yet tested';
export type Mastery = { status: Status; streak: number; everTwo: boolean; timesAsked: number; lastSeq: number | null };
export type MasteryCfg = { qualifyingScore: number; strongStreak: number; decaySessions: number };

export const fresh = (): Mastery => ({ status: 'Not yet tested', streak: 0, everTwo: false, timesAsked: 0, lastSeq: null });

// Tier-1 score for one question = plain average of its category scores (equal weights).
export const techMean = (scores: number[]) => scores.reduce((a, b) => a + b, 0) / scores.length;

// Strong = `strongStreak` qualifying scores in a row. Improving = a live streak of 1-2, or it has
// once had 2 in a row. Weak = tested, but never had 2 in a row.
export function applyScore(m: Mastery, score: number, seq: number, cfg: MasteryCfg): Mastery {
  const streak = score >= cfg.qualifyingScore ? m.streak + 1 : 0;
  const everTwo = m.everTwo || streak >= 2;
  const status: Status = streak >= cfg.strongStreak ? 'Strong' : streak >= 1 || everTwo ? 'Improving' : 'Weak';
  return { status, streak, everTwo, timesAsked: m.timesAsked + 1, lastSeq: seq };
}

// A Strong topic not asked for `decaySessions` completed sessions drops to Improving, streak reset.
export function decay(m: Mastery, currentSeq: number, cfg: MasteryCfg): Mastery | null {
  if (m.status !== 'Strong' || m.lastSeq == null || currentSeq - m.lastSeq < cfg.decaySessions) return null;
  return { ...m, status: 'Improving', streak: 0, everTwo: true };
}
