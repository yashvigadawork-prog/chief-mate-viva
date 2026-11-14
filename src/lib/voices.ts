// Gemini prebuilt voices offered for the examiner. Descriptions are Google's own style words;
// Google does not label gender or accent, so the sampler page lets you judge by ear.
export const VOICES = [
  ['Charon', 'Informative'], ['Orus', 'Firm'], ['Alnilam', 'Firm'], ['Algenib', 'Gravelly'],
  ['Rasalgethi', 'Informative'], ['Iapetus', 'Clear'], ['Schedar', 'Even'], ['Sadaltager', 'Knowledgeable'],
] as const;
export const VOICE_NAMES: string[] = VOICES.map(v => v[0]);
export const SAMPLE_LINE = 'Sit down. Tell me about the hazards of carrying grain, and do not waffle. No. That is not good enough. Let us move on.';
export const PERSONA = 'You are an Indian man in his fifties, a retired sea-going Master Mariner and examiner. You speak Indian English with a natural Indian accent and rhythm, in a deep, steady, unhurried voice.';
