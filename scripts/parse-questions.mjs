// Pulls the questions (and the answers other candidates wrote down, as unverified notes) out of the
// supplied oral-exam recollections: PDF text + photo transcriptions + data/photo-notes.json.
// Writes data/supplied-questions.json so everything can be reviewed. Nothing is invented.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
const T = new URL('../materials/text/', import.meta.url);
const SOURCES = [
  ['759159886-F2-Chief-Mate-Oral-Ques.txt', 'F2 Chief Mate Oral Ques (PDF 759159886)'],
  ['883460151-Function-2-1st-Mate-Orals-Surveyor-Question-updated-till-May25-d3rt9w.txt', 'F2 Orals Surveyor Question Bank Jan-24 to May-25 (PDF 883460151)'],
  ...readdirSync(new URL('../materials/image-text/', import.meta.url)).filter(f => f.endsWith('.txt')).map(f => [`../image-text/${f}`, `Photo: ${f.replace(/\.txt$/, '')}`]),
];
const clean = s => s.replace(/[⁠​ ]/g, ' ').replace(/[ \t]+/g, ' ').trim();
const NOISE = /donate to my NGO|owaysonline|^Page \d+$|^Visit www/i;
const META = /^(date\b|internal|internam|inter\b|int\b|ext\b|external|surveyors?$|questions?$|function$|func\.? ?2|fun ?2|f-?2\b:?$|f1\b|oral took|previous vessel|chief mate|orals? question bank|segregated|from jan|~ all)/i;
const DATE = /^(date\s*[-:]?\s*)?(\d{1,2}(st|nd|rd|th)?[\s\/.\-]*([a-z]{3,9}|\d{1,2})[\s\/.\-,]*(\d{2,4})?)\s*$/i;
const NOTE = /^[-•*–]/;
const photoNotes = existsSync(new URL('photo-notes.json', new URL('../data/', import.meta.url))) ? JSON.parse(readFileSync(new URL('../data/photo-notes.json', import.meta.url), 'utf8')) : {};
const out = []; const stats = {};
for (const [file, label] of SOURCES) {
  const raw = readFileSync(new URL(file, T), 'utf8').split(/\n\n=== PAGE ([^\n]+) ===\n/).slice(1);
  let date = '', n = 0;
  for (let i = 0; i < raw.length; i += 2) {
    const page = raw[i]; let cur = null, inNote = false, dashQ = false;
    for (const l0 of raw[i + 1].split('\n')) {
      const l = clean(l0); if (!l || NOISE.test(l)) continue;
      if (DATE.test(l) && /\d/.test(l) && !/^\d{1,2}[.)]/.test(l)) { date = l.replace(/^date\s*[-:]?\s*/i, ''); cur = null; inNote = false; dashQ = false; continue; }
      if (/^[A-Z][A-Za-z.]*( [A-Z][A-Za-z.]*)?$/.test(l) && l.length < 25 && (/^[A-Z]+$/.test(l) || /^(capt|mr)\b/i.test(l))) { cur = null; inNote = false; continue; }
      if (META.test(l)) { cur = null; inNote = false; continue; }
      if (NOTE.test(l)) {
        const body = l.replace(/^[-•*–]\s*/, '');
        // Some records list their QUESTIONS with dashes (no numbered question before them); others put answer notes under a numbered question.
        if (!cur && !dashQ) dashQ = true;
        if (dashQ) { inNote = false; cur = push(body); } else if (cur) { cur.notes.push(body); inNote = true; }
        continue;
      }
      const num = l.match(/^\d{1,2}\s*[.)]\s*(.+)/);
      if (num) { inNote = false; cur = push(num[1]); continue; }
      if (inNote && cur && /^[a-z(]/.test(l)) { cur.notes[cur.notes.length - 1] += ' ' + l; continue; }   // wrapped note line
      if (cur && !inNote && !/[.?!)\]]$/.test(cur.text) && /^[a-z(]/.test(l)) { cur.text += ' ' + l; continue; } // wrapped question line
      inNote = false; cur = push(l);
    }
    function push(text) {
      text = clean(text).replace(/^[.\-: ]+/, '');
      if (text.length <= 2) return null;
      const q = { text, page, date, source: label, notes: [] }; out.push(q); n++; return q;
    }
  }
  stats[label] = n;
}
// notes read by hand from the photos (answers written next to a question)
for (const [photo, items] of Object.entries(photoNotes))
  for (const [prefix, note] of Object.entries(items)) {
    const q = out.find(x => x.source === `Photo: ${photo}` && x.text.toLowerCase().startsWith(prefix.toLowerCase()));
    if (q) q.notes.push(note); else console.warn('photo note not matched:', photo, prefix);
  }
const seen = new Map(), uniq = [];
for (const q of out) {
  if (q.text.length <= 3) continue;
  const k = q.text.toLowerCase().replace(/\W+/g, ' ').trim() + '|' + q.date + '|' + q.source;
  if (seen.has(k)) { seen.get(k).notes.push(...q.notes); continue; }
  seen.set(k, q); uniq.push(q);
}
writeFileSync(new URL('../data/supplied-questions.json', import.meta.url), JSON.stringify(uniq, null, 1));
console.log(stats, 'unique:', uniq.length, 'with notes:', uniq.filter(q => q.notes.length).length);
