import { q } from './db';
import { webSearch } from './websearch';
import { pickStored, MAX_AGE_DAYS } from './search-store';
import { needsSearchAhead } from './pack-rules';

// Right after an exam is planned: for every question the study material does not clearly cover, search the web NOW, for that question's own topic, and save the answer on the question.
// The examiner gets it with the question (next_question) and the marker reads it from the same place, so neither judges without a fact. Before this, the examiner often did not search
// (20 of 23 "not assessed" questions had no search at all) and a search it did run was saved against whatever question was open, even when it had drifted onto another topic.
// Never breaks setting up the exam: a failed or slow search just means that question starts as before. shortcut: one search per question, no retry; add one if results prove thin.
export async function searchAhead(sessionId: string, budgetMs = 25_000, maxOrd = 1000) { // maxOrd: only the first questions are searched ahead; later ones, if the exam gets that far, use the examiner's own web_search
  const rows = await q<any>(`SELECT sq.id, sq.material, sq.material_quality, qu.text, t.title FROM session_questions sq JOIN questions qu ON qu.id=sq.question_id JOIN topics t ON t.code=sq.topic_code WHERE sq.session_id=$1 AND sq.ord<=$2`, [sessionId, maxOrd]);
  const todo = rows.filter(r => needsSearchAhead(r.material_quality, r.text, (r.material as any[]).map(e => String(e.text))));
  if (!todo.length) return 0;
  const stored = await q<any>(`SELECT query, result, sources, provider, ts FROM search_log WHERE result IS NOT NULL AND affected_assessment AND ts > now() - ($1 || ' days')::interval AND COALESCE(provider,'') NOT LIKE '%(stored%' ORDER BY ts DESC LIMIT 400`, [String(MAX_AGE_DAYS)]).catch(() => []);
  const reason = 'Checked before the exam: the study material may not cover this question';
  const one = async (r: any) => {
    const query = `${r.text} ${r.title}`.slice(0, 400);
    const old = pickStored(query, stored); // an earlier answer to a very similar question: reuse it instead of searching again
    const res = old ? { provider: `${old.provider ?? 'web'} (stored ${new Date(old.ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })})`, text: old.result as string, sources: Array.isArray(old.sources) ? old.sources : [], tried: [] as string[] }
      : await webSearch(query);
    if (!res) return;
    await q(`INSERT INTO search_log(session_id,session_question_id,query,reason,affected_assessment,sources,origin,provider,result) VALUES ($1,$2,$3,$4,true,$5,'prep',$6,$7)`,
      [sessionId, r.id, query, reason + (res.tried.length ? ` [${res.tried.join('; ')}]` : ''), JSON.stringify(res.sources), res.provider, res.text]);
  };
  await Promise.race([Promise.allSettled(todo.map(one)), new Promise(r => setTimeout(r, budgetMs))]);
  return todo.length;
}
