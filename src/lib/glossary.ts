// Cargo-operations acronyms that appear in the question bank, so a search for "AHM" can find "allowable heeling moment" in the study material.
// Each expansion should be checked against the study material's own wording (AHM is "allowable" there, not "assumed": the first version was wrong and a real draft showed it).
// Used ONLY to widen a search. It never supplies a fact to a pack (packs may only use what the sources say), so a loose expansion costs a worse search, nothing worse.
// Pure on purpose (no imports) so it can be tested.
const G: Record<string, string> = {
  ahm: 'allowable heeling moment', vhm: 'volumetric heeling moment', csm: 'cargo securing manual', css: 'code of safe practice for cargo stowage and securing',
  csc: 'international convention for safe containers', igc: 'international gas carrier code liquefied gases', ibc: 'international bulk chemical code',
  imsbc: 'international maritime solid bulk cargoes code', imdg: 'international maritime dangerous goods code', isgott: 'international safety guide oil tankers terminals',
  vgm: 'verified gross mass', tml: 'transportable moisture limit', fmp: 'flow moisture point', aor: 'angle of repose', lel: 'lower explosive limit', tlv: 'threshold limit value',
  ocimf: 'oil companies international marine forum', mfag: 'medical first aid guide dangerous goods', blu: 'code safe loading unloading bulk carriers', roro: 'roll on roll off',
  lng: 'liquefied natural gas', lpg: 'liquefied petroleum gas', ems: 'emergency schedules dangerous goods fire spillage',
  // Short or common-looking ones: only expanded when written in capitals, so "cow" the animal or "doc" the word is left alone.
  cow: 'crude oil washing', doc: 'document of compliance', sf: 'stowage factor', gm: 'metacentric height', ld: 'load density', pv: 'pressure vacuum valve',
  ig: 'inert gas', dg: 'dangerous goods', bl: 'bill of lading', lop: 'letter of protest',
};
const UPPER_ONLY = new Set(['cow', 'doc', 'sf', 'gm', 'ld', 'pv', 'ig', 'dg', 'bl', 'lop']);

// Adds the spelled-out words after the question. Returns which acronyms were expanded, so a caller can show or log it.
export function expandAcronyms(text: string): { text: string; added: string[] } {
  const added: string[] = [], seen = new Set<string>();
  for (const tok of text.match(/\b[A-Za-z]{2,6}\b/g) ?? []) {
    const k = tok.toLowerCase(); if (!G[k] || seen.has(k)) continue;
    if (UPPER_ONLY.has(k) && tok !== tok.toUpperCase()) continue;
    seen.add(k); added.push(k.toUpperCase());
  }
  return { text: added.length ? `${text} ${added.map(a => G[a.toLowerCase()]).join(' ')}` : text, added };
}
export const GLOSSARY_SIZE = Object.keys(G).length;
