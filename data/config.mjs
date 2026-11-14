// Editable settings. Re-run `npm run db:setup` after editing to push changes to the database.
// Categories are rows in the database: scoring, reports and dashboard read them from there,
// so none of these names is hardcoded in the code.

export const RUBRIC_CATEGORIES = [
  // tier 1 = per question (drives topic mastery)
  { key: 'technical', tier: 1, sort: 1, name: 'Technical accuracy & regulation/code citing',
    descriptor: 'Correct per the syllabus; cites the right source (SOLAS, MARPOL Annex, IMDG Code, IMSBC Code, ISGOTT, IGC/IBC Code, Grain Code, company SMS) where one applies.' },
  { key: 'judgement', tier: 1, sort: 2, name: 'Practical application & judgement',
    descriptor: 'The decision or approach is acceptable considering ship safety and prevailing conditions, including cargo calculations (draft survey, ASTM tables, wedge formula) where relevant.' },
  { key: 'safety', tier: 1, sort: 3, name: 'Safety & risk recognition',
    descriptor: 'Unacceptable or unforeseen variations in cargo condition are promptly recognised and the right remedial action is identified.' },
  // tier 2 = per session (scored once, holistic)
  { key: 'articulation', tier: 2, sort: 1, name: 'Articulation & clarity', descriptor: 'Clear and confident expression.' },
  { key: 'coherence', tier: 2, sort: 2, name: 'Logical coherence', descriptor: 'Consistency and flow of reasoning.' },
  { key: 'stress', tier: 2, sort: 3, name: 'Stress handling', descriptor: 'Composure under pressure.' },
  { key: 'engagement', tier: 2, sort: 4, name: 'Examiner engagement', descriptor: 'Effective communication with the examiner and responding appropriately to challenges.' },
  { key: 'readiness', tier: 2, sort: 5, name: 'Examination readiness',
    descriptor: 'Overall demonstration of preparedness for the Chief Mate Function 2 oral examination: technical command, practical judgement, safety awareness, communication and ability to withstand examination pressure. Not a pass/fail verdict.' },
];

export const RUBRIC_BANDS = [
  { score: 5, label: 'Excellent', description: 'Fully correct or strong, cites the right source where applicable, delivered confidently.' },
  { score: 4, label: 'Good', description: 'Correct and complete, only trivial imprecision.' },
  { score: 3, label: 'Satisfactory', description: 'Core concept right, but missed a key specific (wrong/missing citation, incomplete step, vague detail).' },
  { score: 2, label: 'Poor', description: 'Major gaps. Partially relevant and would not survive a real follow-up push.' },
  { score: 1, label: 'Very poor', description: 'Wrong, unsafe, or no real answer/trait shown.' },
];

// Add or edit profiles here (or directly in the examiner_profiles table). The examiner
// personality that is shared by all profiles lives in src/lib/examiner.ts; only tactics differ.
export const PROFILES = [
  { key: 'silent_clipped', name: 'Silent and clipped',
    tactics: 'Ask short, clipped questions. Say very little. Leave long silences after answers and do not fill them. Show minimal reaction. Expect an immediate, precise answer and respond to padding with a curt "Next." or "Is that all?".' },
  { key: 'aggressive_probing', name: 'Aggressive probing',
    tactics: 'Press with escalating technical sub-questions. Whenever an explanation is weak, challenge it directly and push deeper into that exact point until the gap is exposed or the candidate shows real command.' },
  { key: 'trick_heavy', name: 'Trick-question-heavy',
    tactics: 'Deliberately slip incorrect premises into your questions and statements to test whether the candidate notices and corrects them or blindly agrees. Use these traps often.' },
  { key: 'relentless_technical', name: 'Relentless technical examiner',
    tactics: 'Demand exact terminology. Press for the specific regulation, code, chapter or annex. Test calculations, step-by-step procedures and operational details. Do not accept "as per the rules" without the rule being named.' },
];

// Mastery rules (the user asked for these to be configurable).
export const APP_CONFIG = {
  mastery: { qualifyingScore: 4.0, strongStreak: 3, decaySessions: 10 },
  sessionTypes: { 25: { mainQuestions: 6 }, 45: { mainQuestions: 12 } },
  defaultNewRatio: 70,
  tone: { rudeChance: 0.5 }, // chance the examiner turns openly rude after a rambling, wrong or partly right answer
  voice: { name: 'Charon' }, // pick another on the /voices page
  searchQuota: { warnAt: 50, note: 'Set to the free grounding allowance shown in Google AI Studio for your key; the app warns when this count is reached.' },
};
