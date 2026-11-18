import { retrieve, type Excerpt, type Retrieval } from './material';
import { expandAcronyms } from './glossary.ts';

// Study-material search for drafting a reference pack. It is NOT the shared retrieve() used for marking and the live exam (changing that would change how sessions are marked);
// it wraps it: the acronyms in the question are spelled out, the question's own words are searched first, and the topic title is only added when that finds too little.
// Before this, the topic title was always added, and a question filed under the wrong topic (for example "What is AHM?" under dangerous goods) was searched in the wrong documents.
export async function retrievePack(question: string, topicTitle: string): Promise<Retrieval & { via: 'question' | 'question+topic'; expanded: string[] }> {
  const { text, added } = expandAcronyms(question);
  const first = await retrieve(text, 6, 20);
  if (first.excerpts.length >= 3) return { ...first, via: 'question', expanded: added };
  const second = await retrieve(`${text} ${topicTitle}`, 6, 20);
  const seen = new Set(first.excerpts.map(e => e.id));
  const excerpts: Excerpt[] = [...first.excerpts, ...second.excerpts.filter(e => !seen.has(e.id))].slice(0, 6);
  return { excerpts, quality: first.quality === 'strong' ? 'strong' : second.quality, via: 'question+topic', expanded: added };
}
