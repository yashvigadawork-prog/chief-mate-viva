// Step 5 of the fast-start work: a drafted pack is approved automatically ONLY when every automatic check passed. Anything flagged stays a draft for the owner.
// Pure (no database, no environment), so each rule can be tested. The one place that applies it is the automatic approval in hl-pack.ts.
import type { Check } from './pack-rules.ts';

export type AutoApproveInput = {
  checks?: Check;            // present only when the quote checks ran (PACK_QUOTES=1); a pack without checks is never auto-approved
  insufficient: boolean;
  essentialCount: number;
  modelAnswerCount: number;
  ownerApprovedExists: boolean; // the owner already approved a version of this question: a new draft never silently replaces it
};

// ok = approve now. why = the plain reason when not (shown nowhere to the candidate; useful in logs and tests).
export function autoApproveDecision(p: AutoApproveInput): { ok: true } | { ok: false; why: string } {
  if (!p.checks) return { ok: false, why: 'no automatic checks ran' };
  if (p.insufficient) return { ok: false, why: 'sources too thin' };
  if (!p.checks.ok) return { ok: false, why: 'automatic checks flagged it' };
  if (p.checks.items === 0 || p.checks.verified !== p.checks.items) return { ok: false, why: 'some items are not verified' };
  if (p.essentialCount < 3 || p.modelAnswerCount < 1) return { ok: false, why: 'too few essential points or no model answer' };
  if (p.ownerApprovedExists) return { ok: false, why: 'the owner already approved a version' };
  return { ok: true };
}
