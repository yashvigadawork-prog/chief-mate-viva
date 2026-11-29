import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { retrieve } from '@/lib/material';
import { webSearch } from '@/lib/websearch';
import { pickStored, MAX_AGE_DAYS } from '@/lib/search-store';
import { pickRude } from '@/lib/rude';
import { tooSoon, stuck } from '@/lib/pacing';

export const maxDuration = 30;

// Runs the examiner's function calls. The one-nudge rule lives HERE (a database counter),
// not in the prompt, so the model cannot talk its way past it.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { name, args = {} } = await req.json();
  const [s] = await q<any>(`SELECT * FROM sessions WHERE id=$1`, [id]);
  if (!s || s.status !== 'in_progress') return NextResponse.json({ error: 'Session is not open' }, { status: 409 });

  if (name === 'next_question' || name === 'start_question') { // start_question is the old name, kept so an exam already running still works
    // The model's own count can be wrong after the voice connection refreshes (it asked question 1 again, or went back a question), so the server decides.
    const base = `SELECT sq.*, qu.text, qu.kind, qu.source_ref, qu.notes, t.title AS topic_title, t.items FROM session_questions sq
      JOIN questions qu ON qu.id=sq.question_id JOIN topics t ON t.code=sq.topic_code WHERE sq.session_id=$1 AND `;
    // next_question always gives the next unasked question. The old start_question asking again for the open question just returns it.
    // Pacing: not yet. Keeps the examiner on this question (follow-ups) until it has had its minimum time, unless the exam is nearly over.
    if (name === 'next_question') {
      const [t] = await q<any>(`SELECT extract(epoch FROM now() - COALESCE((SELECT min(ts) FROM turns WHERE session_id=$1), $2))::int AS elapsed,
        (SELECT extract(epoch FROM now() - asked_at)::int FROM session_questions WHERE session_id=$1 AND status='asked' ORDER BY ord DESC LIMIT 1) AS on_q,
        (SELECT text FROM turns WHERE session_id=$1 AND role='candidate' AND ts >= (SELECT asked_at FROM session_questions WHERE session_id=$1 AND status='asked' ORDER BY ord DESC LIMIT 1) ORDER BY client_seq DESC LIMIT 1) AS latest,
        (SELECT count(*) FROM turns WHERE session_id=$1 AND role='examiner' AND ts >= (SELECT asked_at FROM session_questions WHERE session_id=$1 AND status='asked' ORDER BY ord DESC LIMIT 1))::int AS ex_lines,
        (SELECT extract(epoch FROM now() - max(ts))::int FROM turns WHERE session_id=$1 AND role='examiner') AS since_ex`, [id, s.started_at]);
      const left = s.duration_min * 60 - t.elapsed;
      // The examiner says the candidate is stuck: believe it only if the saved transcript agrees (it cannot just claim it to skip ahead).
      if (!(args.candidate_does_not_know === true && stuck(t.latest, t.ex_lines, t.since_ex)) && tooSoon(t.on_q, left)) return NextResponse.json({ stay: true, note: `Do NOT move on yet. You have had only ${t.on_q} seconds on this question and the exam has about ${Math.round(left / 60)} minutes left. Do not say "Next" or hint that you are leaving it. Ask one more follow-up on the weakest or a different point of THIS question (a regulation, a number, a safety precaution, a practical what-if), then call next_question again later.` });
    }
    let sq: any = name === 'start_question' ? (await q<any>(base + `sq.ord=$2 AND sq.status='asked' AND sq.ord=(SELECT max(ord) FROM session_questions WHERE session_id=$1 AND status='asked')`, [id, Number(args.index)]))[0] : undefined;
    if (!sq) sq = (await q<any>(base + `sq.status='planned' ORDER BY sq.ord LIMIT 1`, [id]))[0];
    if (!sq) return NextResponse.json({ done: true, note: 'No more main questions. Close the exam and call end_exam.' });
    await q(`UPDATE session_questions SET status='asked', asked_at=now() WHERE id=$1`, [sq.id]);
    // A web fact found before the exam for this very question (see search-ahead.ts).
    const [pre] = await q<any>(`SELECT result FROM search_log WHERE session_question_id=$1 AND origin='prep' AND result IS NOT NULL ORDER BY id LIMIT 1`, [sq.id]);
    const note = pre ? 'A web result for this question is in web_result (it is NOT from the study material). Use it for any point the excerpts do not cover; call web_search only for what neither covers.'
      : sq.material_quality === 'strong' ? 'Material covers this well.'
      : sq.material_quality === 'weak' ? 'Material only partly covers this. For any point the excerpts do not cover, call web_search before judging.'
      : 'The uploaded material does NOT cover this. Call web_search for the facts before judging any answer.';
    return NextResponse.json({
      ord: sq.ord, question: sq.text, question_origin: sq.kind === 'supplied' ? 'real surveyor/captain question' : 'built from the syllabus',
      topic: `${sq.topic_code} ${sq.topic_title}`, syllabus_items: sq.items, is_repeat: sq.is_repeat,
      material_quality: sq.material_quality, note, ...(pre ? { web_result: String(pre.result).slice(0, 3000) } : {}),
      unverified_recollections: (sq.notes as string[]).slice(0, 5),
      excerpts: (sq.material as any[]).map(e => ({ id: e.id, source: `${e.doc} ${e.pages}`, text: e.text })),
    });
  }
  if (name === 'lookup_material') {
    const r = await retrieve(String(args.query ?? ''), 3);
    const [cur] = await q<any>(`SELECT id, material FROM session_questions WHERE session_id=$1 AND status='asked' ORDER BY ord DESC LIMIT 1`, [id]);
    if (cur && r.excerpts.length) {
      const have = new Set((cur.material as any[]).map(e => e.id));
      const add = r.excerpts.filter(e => !have.has(e.id));
      if (add.length) await q(`UPDATE session_questions SET material = material || $2::jsonb WHERE id=$1`, [cur.id, JSON.stringify(add)]);
    }
    return NextResponse.json({ quality: r.quality, excerpts: r.excerpts.map(e => ({ id: e.id, source: `${e.doc} ${e.pages}`, text: e.text })),
      note: r.quality === 'strong' ? '' : 'Thin match. Do not judge points this does not cover without a web_search.' });
  }
  if (name === 'web_search') {
    const query = String(args.query ?? '').slice(0, 400);
    const [cur] = await q<any>(`SELECT id FROM session_questions WHERE session_id=$1 AND status='asked' ORDER BY ord DESC LIMIT 1`, [id]);
    // An earlier exam may already have researched this: reuse that answer (very similar query, under 90 days old) instead of searching again.
    const reason = String(args.reason ?? 'Study material did not cover this').slice(0, 250);
    const stored = pickStored(query, await q<any>(`SELECT query, result, sources, provider, ts FROM search_log WHERE result IS NOT NULL AND affected_assessment AND ts > now() - ($1 || ' days')::interval AND COALESCE(provider,'') NOT LIKE '%(stored%' ORDER BY ts DESC LIMIT 400`, [String(MAX_AGE_DAYS)]).catch(() => []));
    if (stored) {
      const when = new Date(stored.ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
      const src: any[] = Array.isArray(stored.sources) ? stored.sources : [];
      await q(`INSERT INTO search_log(session_id,session_question_id,query,reason,affected_assessment,sources,origin,provider,result) VALUES ($1,$2,$3,$4,true,$5,'live',$6,$7)`,
        [id, cur?.id ?? null, query, `${reason} [reused the stored answer from the search on ${when}: "${stored.query.slice(0, 120)}"]`, JSON.stringify(src), `${stored.provider ?? 'web'} (stored ${when})`, stored.result]);
      return NextResponse.json({ available: true, from: `STORED WEB RESULT from an earlier search on ${when} (not the candidate's study material)`, answer: stored.result, sources: src.map((x: any) => x.title || x.uri).slice(0, 4) });
    }
    const r = await webSearch(query);
    await q(`INSERT INTO search_log(session_id,session_question_id,query,reason,affected_assessment,sources,origin,provider,result) VALUES ($1,$2,$3,$4,$5,$6,'live',$7,$8)`,
      [id, cur?.id ?? null, query, (String(args.reason ?? 'Study material did not cover this').slice(0, 250) + ' [' + (r?.tried ?? ['no service available']).join('; ') + ']'), r ? true : false, JSON.stringify(r?.sources ?? []), r?.provider ?? 'none', r?.text ?? null]);
    if (!r) return NextResponse.json({ available: false, note: 'No web search is available right now. Do NOT judge or assert anything this point needs. Move on to a different point.' });
    return NextResponse.json({ available: true, from: 'WEB (not the candidate\'s study material)', answer: r.text, sources: r.sources.map(s => s.title || s.uri).slice(0, 4) });
  }
  if (name === 'tone_check') {
    const cfg = (await q<any>(`SELECT value FROM app_config WHERE key='tone'`))[0]?.value ?? { rudeChance: 0.5 };
    const rude = Math.random() < cfg.rudeChance;
    const log = (line: string | null) => q(`UPDATE sessions SET tone_log = tone_log || $2::jsonb WHERE id=$1`, [id, JSON.stringify([{ at: new Date().toISOString(), type: args.answer_type ?? null, rude, line }])]);
    if (!rude) { await log(null); return NextResponse.json({ rude, note: 'Stay strict and flat this time. Do not be warm.' }); }
    const recent = (await q<any>(`SELECT rude_used FROM sessions WHERE id<>$1 AND mode<>'human' ORDER BY started_at DESC LIMIT 2`, [id])).flatMap(r => r.rude_used ?? []);
    const line = pickRude(args.answer_type, s.rude_used ?? [], recent);
    await q(`UPDATE sessions SET rude_used = rude_used || to_jsonb($2::text) WHERE id=$1`, [id, line]);
    await log(line);
    return NextResponse.json({ rude, line, note: `Be openly rude and cutting in this reply, about the answer only. No swearing, no personal remarks, no hints. Open your reply with exactly this line, word for word: "${line}" Then move on, or add at most one short sentence of your own.` });
  }
  if (name === 'request_nudge') {
    const r = await q(`UPDATE sessions SET nudge_used = nudge_used + 1 WHERE id=$1 AND nudge_used < nudge_limit RETURNING nudge_used`, [id]);
    return NextResponse.json({ granted: r.length > 0, note: r.length ? 'Granted. This was your only nudge for the whole exam.' : 'Denied. No nudge left. Do not hint; move on.' });
  }
  return NextResponse.json({ error: 'Unknown function' }, { status: 400 });
}
