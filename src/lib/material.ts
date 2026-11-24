import { q } from './db';

export type Excerpt = { id: number; doc: string; pages: string; text: string; rank: number };
export type Retrieval = { excerpts: Excerpt[]; quality: 'strong' | 'weak' | 'none' };

const STOP = new Set('what when which will does that this with from have about your into than then them they were been being their there these those would could should shall also only some such more most other over under between during after before while where whom whose how why and for the are was can not you any all out per via has had its our who use used using give tell explain describe define list state'.split(' '));

// Documents the user marked as key study material: their excerpts rank 1.5x higher, so they come first when matches are close.
export const KEY_DOCS = ['F2 Anuj Final Rev'];

// Searches the uploaded study material. Quality is reported honestly so the examiner
// (and the scorer) know when the material does not really cover the point.
export async function retrieve(query: string, limit = 3, maxWords = 14): Promise<Retrieval> {
  const words = [...new Set(query.toLowerCase().match(/[a-z][a-z0-9]{2,}/g) ?? [])].filter(w => !STOP.has(w)).slice(0, maxWords);
  if (!words.length) return { excerpts: [], quality: 'none' };
  const rows = await q<{ id: number; doc: string; page_from: number; page_to: number; content: string; r: number; hits: number }>(
    `WITH qq AS (SELECT to_tsquery('english', $1) AS t)
     SELECT id, doc, page_from, page_to, content, ts_rank_cd(tsv, qq.t) * (CASE WHEN doc = ANY($4::text[]) THEN 1.5 ELSE 1 END) AS r,
            (SELECT count(*) FROM unnest($2::text[]) w WHERE tsv @@ plainto_tsquery('english', w))::int AS hits
     FROM material_chunks, qq WHERE tsv @@ qq.t ORDER BY r DESC LIMIT $3`,
    [words.join(' | '), words, limit, KEY_DOCS]);
  const excerpts = rows.map(r => ({ id: r.id, doc: r.doc, pages: r.page_from === r.page_to ? `p${r.page_from}` : `pp${r.page_from}-${r.page_to}`, text: r.content.slice(0, 1800), rank: +r.r }));
  // "strong" = the best piece contains most of the key words; otherwise the match is thin.
  const best = rows[0];
  const quality = !best ? 'none' : best.hits >= Math.max(2, Math.ceil(words.length * 0.6)) ? 'strong' : 'weak';
  return { excerpts, quality };
}
