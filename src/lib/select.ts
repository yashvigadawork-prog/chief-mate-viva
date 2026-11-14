import { q } from './db';
import { retrieve, type Retrieval } from './material';

export type Planned = {
  question_id: number; text: string; kind: string; source_ref: string;
  topic_code: string; topic_title: string; is_repeat: boolean; times_asked_before: number;
  items: Record<string, string[]>; retrieval: Retrieval;
};

const pickRandom = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

// Builds the question list for a session: repeats come only from Weak/Improving topics
// (weakest first), the rest are new questions, favouring real surveyor-asked ones and
// topics asked least. Reports honestly if there were not enough repeats.
export async function planSession(target: number, newRatio: number) {
  let nRepeat = Math.round((target * (100 - newRatio)) / 100);
  const chosen: { id: number; topic: string; repeat: boolean; before: number }[] = [];
  const usedTopics = new Set<string>();

  const repeatPool = await q<{ id: number; topic_code: string; status: string; times: number; last_score: number | null }>(
    `SELECT qu.id, qu.topic_code, tm.status, tm.times_asked AS times,
            (SELECT sq.tech_mean FROM session_questions sq JOIN sessions s ON s.id=sq.session_id
              WHERE sq.question_id=qu.id AND s.status='completed' AND sq.tech_mean IS NOT NULL ORDER BY s.ended_at DESC LIMIT 1) AS last_score
     FROM questions qu JOIN topic_mastery tm ON tm.topic_code=qu.topic_code
     WHERE tm.status IN ('Weak','Improving') AND qu.active
       AND EXISTS (SELECT 1 FROM session_questions sq JOIN sessions s ON s.id=sq.session_id
                   WHERE sq.question_id=qu.id AND s.status='completed' AND sq.status='asked')
     ORDER BY (tm.status='Weak') DESC, last_score ASC NULLS LAST, random()`);
  for (const r of repeatPool) {
    if (chosen.length >= nRepeat) break;
    if (usedTopics.has(r.topic_code)) continue;
    usedTopics.add(r.topic_code);
    chosen.push({ id: r.id, topic: r.topic_code, repeat: true, before: r.times });
  }
  const repeatShortfall = nRepeat - chosen.length;

  const topics = await q<{ code: string; times: number }>(
    `SELECT t.code, COALESCE(tm.times_asked,0) AS times FROM topics t LEFT JOIN topic_mastery tm ON tm.topic_code=t.code
     WHERE t.is_leaf AND EXISTS (SELECT 1 FROM questions WHERE topic_code=t.code AND active) ORDER BY times, random()`);
  const asked = new Set((await q<{ question_id: number }>(
    `SELECT DISTINCT sq.question_id FROM session_questions sq JOIN sessions s ON s.id=sq.session_id WHERE sq.status='asked' AND s.status='completed'`)).map(r => r.question_id));
  const taken = new Set(chosen.map(c => c.id));
  while (chosen.length < target) {
    const open = topics.filter(t => !usedTopics.has(t.code));
    const pool = open.length ? open : topics;
    const least = Math.min(...pool.map(t => t.times));
    const topic = pickRandom(pool.filter(t => t.times === least)).code;
    usedTopics.add(topic);
    const cands = await q<{ id: number; kind: string }>(
      `SELECT id, kind FROM questions WHERE topic_code=$1 AND active AND (kind <> 'supplied' OR length(text) >= 12)`, [topic]);
    const fresh = cands.filter(c => !asked.has(c.id) && !taken.has(c.id));
    const supplied = fresh.filter(c => c.kind === 'supplied');
    const c = pickRandom(supplied.length ? supplied : fresh.length ? fresh : cands);
    taken.add(c.id);
    chosen.push({ id: c.id, topic, repeat: false, before: 0 });
  }

  const planned: Planned[] = [];
  for (const c of chosen) {
    const [row] = await q<any>(
      `SELECT qu.id, qu.text, qu.kind, qu.source_ref, t.code, t.title, t.items FROM questions qu JOIN topics t ON t.code=qu.topic_code WHERE qu.id=$1`, [c.id]);
    const retrieval = await retrieve(`${row.text} ${row.title}`);
    planned.push({ question_id: row.id, text: row.text, kind: row.kind, source_ref: row.source_ref, topic_code: row.code, topic_title: row.title,
      is_repeat: c.repeat, times_asked_before: c.before || (await q<{ n: number }>(`SELECT times_asked AS n FROM topic_mastery WHERE topic_code=$1`, [row.code]))[0]?.n || 0,
      items: row.items, retrieval });
  }
  // Random order, but keep repeats and new mixed through the session.
  planned.sort(() => Math.random() - 0.5);
  return { planned, repeatShortfall };
}
