import { q, tx } from './db';
import { retrieve } from './material';
import { generate, AiWait, type Task } from './ai';
import { pool } from './pool';
import { citedIds, groupPrompt, guideOf, quoteOk, singlePrompt, type Block } from './marking-prompt';
import { applyScore, decay, fresh, techMean, type Mastery, type MasteryCfg } from './mastery';

type Cat = { key: string; tier: number; name: string; descriptor: string };
type Band = { score: number; label: string; description: string };
type Turn = { role: 'examiner' | 'candidate'; text: string; session_question_id: number | null; ts: string };

function parseJson(text: string): any | null {
  const m = text.match(/\{[\s\S]*\}/); if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

const ask = (prompt: string, task: Task, sessionId: string, deadline?: number) => generate(task, { contents: prompt, sessionId, deadline });

// What the report page shows while marking is under way: each finished question with its technical mean (null = could not be assessed reliably).
export type Done = { code: string; title: string; mean: number | null };
const meanOf = (r: any): number | null => { if (r?.none) return 1; const v = Object.values(r?.scores ?? {}).map((x: any) => x.score); return r?.basis === 'insufficient' || !v.length ? null : Math.round(v.reduce((a: number, b: number) => a + b, 0) / v.length * 10) / 10; };

const rubricText = (cats: Cat[], bands: Band[], anchors: any[]) =>
  `CATEGORIES (each scored 1-5, all equal weight):\n${cats.map(c => `- ${c.key}: ${c.name}. ${c.descriptor}`).join('\n')}\n` +
  `SCORE BANDS:\n${bands.map(b => `${b.score} = ${b.label}: ${b.description}`).join('\n')}` +
  (anchors.length ? `\nANCHOR EXAMPLES:\n${anchors.map(a => `${a.category_key} @${a.score}: ${a.anchor_text}`).join('\n')}` : '');

const RULES = `Rules:
- Judge ONLY against the study-material excerpts given (cite their ids) and, where present, the WEB RESULTS the examiner fetched during the exam (say so if you rely on them). If neither covers a point, you cannot judge it. Never use your own unverified memory as the basis for a technical judgement, and never invent a regulation or number.
- Every score needs 1-3 evidence quotes copied EXACTLY (word for word) from the CANDIDATE's answer. Do not paraphrase quotes. Do not reward confident delivery on its own. A safety-critical error must lower the relevant category.
- The model answer, essential points and references are for the candidate's later review only. Build them from the same excerpts and web results, never from memory; do not copy the candidate's words. Mark each essential point "shown" true only if the candidate actually made it.
- Set "asked_planned" to false ONLY if no EXAMINER line asks the MAIN QUESTION in any wording (the examiner asked about something else instead). Rewording it, or follow-ups that branch away after asking it, still count as true.
- If you cannot assess the technical content reliably, set basis to "insufficient" and say exactly what is missing. Do not guess.`;

// Everything the model needs to judge one question. Also adds study-material excerpts found from what was actually said, so follow-ups are judged against the right pages.
async function prep(sq: any, turns: Turn[], searches: any[]) {
  const answer = turns.filter(t => t.role === 'candidate').map(t => t.text).join(' ');
  if (!answer.trim()) return null;
  const convo = turns.map(t => `${t.role === 'examiner' ? 'EXAMINER' : 'CANDIDATE'}: ${t.text}`).join('\n');
  const seen = new Set((sq.material as any[]).map(e => e.id));
  for (const text of [sq.text as string, turns.filter(t => t.role === 'examiner').map(t => t.text).join(' '), answer]) {
    for (const e of (await retrieve(text, 3, 24)).excerpts) if (!seen.has(e.id) && seen.size < 12) { seen.add(e.id); (sq.material as any[]).push(e); }
  }
  const found = searches.filter(s => s.result);
  const block: Block = { id: `q${sq.id}`, topic: `${sq.topic_code} ${sq.topic_title}`, question: sq.text, quality: sq.material_quality,
    excerpts: (sq.material as any[]).map(e => `[${e.id}] (${e.doc} ${e.pages}) ${e.text}`).join('\n\n') || '(none retrieved)',
    web: found.length ? '\n' + found.map(s => `Query "${s.query}" via ${s.provider}:\n${s.result}`).join('\n---\n') : 'none', convo };
  return { sq, answer, block, webHappened: found.length > 0 };
}
type Prep = NonNullable<Awaited<ReturnType<typeof prep>>>;

// Checks one question's reply from the model. Returns the result to save (out.bad > 0 means something was invalid), or null if there was nothing usable.
function validate(j: any, p: Prep, t1: Cat[]) {
  if (!j?.scores) return null;
  // The examiner swapped in its own question: these answers say nothing about the planned topic, so no score, no model answer, no mastery change.
  if (j.asked_planned === false) return { material: p.sq.material, basis: 'insufficient', missing: 'The examiner never asked this planned question and asked about something else instead, so your answers below were not marked against it.', gaps: [], safety: [], scores: {} as any, bad: 0, guide: null };
  const ids = new Set((p.sq.material as any[]).map(e => e.id));
  let basis = j.basis as string;
  const sup = citedIds(j.supporting_excerpt_ids, ids);
  const claimed = basis;
  if ((basis === 'material' || basis === 'mixed') && !sup.length) basis = p.webHappened ? 'web' : 'insufficient';
  if (basis === 'web' && !p.webHappened) basis = 'insufficient';
  // Say the real reason: the marker's own citation could not be checked (not "the material did not cover this").
  const missing = basis === 'insufficient' && claimed !== 'insufficient' && !j.missing ? 'The marker did not name any of the study-material excerpts it was given, so its mark could not be checked.' : j.missing;
  const out: any = { material: p.sq.material, basis, missing, gaps: j.gaps ?? [], safety: j.safety_errors ?? [], scores: {}, bad: 0, guide: guideOf(j, p.answer) };
  for (const c of t1) {
    const s = j.scores[c.key]; if (!s) { out.bad++; continue; }
    const ev = (s.evidence ?? []).filter((e: string) => quoteOk(e, p.answer));
    const score = Math.round(Number(s.score));
    if (!(score >= 1 && score <= 5)) { out.bad++; continue; }
    if (!ev.length && score > 1) out.bad++;
    out.scores[c.key] = { score, explanation: String(s.explanation ?? ''), evidence: ev, verified: ev.length > 0 || score === 1 };
  }
  return out;
}

// One question in one request, with one retry if its quotes or fields were invalid.
async function scoreOne(p: Prep, t1: Cat[], rubric: string, deadline?: number) {
  const keys = t1.map(c => c.key); let last: any = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await ask(singlePrompt(p.block, rubric, RULES, keys) + (attempt ? `\n\nYour previous reply had quotes that were not word-for-word in the candidate's answer or invalid fields. Fix this.` : ''), 'exam_score_question', p.sq.session_id, deadline);
    const out = validate(parseJson(r.text), p, t1); if (!out) continue;
    last = out; if (!out.bad) break;
  }
  return last ?? { failed: true as const };
}

// A group of questions. SCORE_GROUP=1 (the default) is one question per request. With more, the questions share one request; any question whose part of the reply is
// missing or invalid is marked again on its own, so a group never lowers the standard, it only saves requests.
async function scoreGroup(group: any[], turnsOf: (sq: any) => Turn[], searchesOf: (sq: any) => any[], cats: Cat[], bands: Band[], anchors: any[], deadline?: number) {
  const t1 = cats.filter(c => c.tier === 1), rubric = rubricText(t1, bands, anchors), keys = t1.map(c => c.key);
  const out = new Map<number, any>(); const preps: Prep[] = [];
  for (const sq of group) { const p = await prep(sq, turnsOf(sq), searchesOf(sq)); if (p) preps.push(p); else out.set(sq.id, { none: true as const }); }
  if (preps.length > 1) {
    try {
      const j = parseJson((await ask(groupPrompt(preps.map(p => p.block), rubric, RULES, keys), 'exam_score_question', group[0].session_id, deadline)).text);
      for (const p of preps) { const o = validate(j?.questions?.[`q${p.sq.id}`], p, t1); if (o && !o.bad) out.set(p.sq.id, o); }
    } catch (e) { if (e instanceof AiWait) throw e; /* any other problem with the group reply: fall back to one by one */ }
  }
  for (const p of preps) if (!out.has(p.sq.id)) out.set(p.sq.id, await scoreOne(p, t1, rubric, deadline));
  return group.map(sq => out.get(sq.id));
}

async function scoreSessionLevel(cats: Cat[], bands: Band[], anchors: any[], turns: Turn[], ctx: string, sessionId: string) {
  const t2 = cats.filter(c => c.tier === 2);
  const transcript = turns.map(t => `[${new Date(t.ts).toISOString().slice(11, 19)}] ${t.role === 'examiner' ? 'EXAMINER' : 'CANDIDATE'}: ${t.text}`).join('\n');
  const prompt = `You are marking the HOLISTIC delivery of a whole Chief Mate Function 2 oral exam practice session (not individual answers). You only have a text transcript with timestamps: you cannot hear tone, so judge from wording, hesitation words, answer length, response to challenges and interruptions, and recovery after mistakes. Say when evidence is thin.\n\n${ctx}\n\nTRANSCRIPT:\n${transcript}\n\n${rubricText(t2, bands, anchors)}\n\n` +
    `Rules: every score needs 1-3 evidence quotes copied EXACTLY from the CANDIDATE's lines; explain briefly. No pass/fail verdict.\nReply with ONLY JSON: {"scores":{${t2.map(c => `"${c.key}":{"score":1-5,"explanation":"...","evidence":["exact quote"]}`).join(',')}}}`;
  const candText = turns.filter(t => t.role === 'candidate').map(t => t.text).join(' ');
  let out: any = {};
  for (let attempt = 0; attempt < 2; attempt++) {
    const j = parseJson((await ask(prompt, 'exam_score_session', sessionId)).text); if (!j?.scores) continue;
    out = {}; let bad = 0;
    for (const c of t2) {
      const s = j.scores[c.key]; const score = Math.round(Number(s?.score));
      if (!s || !(score >= 1 && score <= 5)) { bad++; continue; }
      const ev = (s.evidence ?? []).filter((e: string) => quoteOk(e, candText));
      if (!ev.length) bad++;
      out[c.key] = { score, explanation: String(s.explanation ?? ''), evidence: ev, verified: ev.length > 0 };
    }
    if (!bad) break;
  }
  return out;
}

// Marking is slow (about a minute a question) and the request has a 5-minute limit, so each request marks what fits, saves it, and says 'partial'. The page then asks again until it is done.
// If Google is busy or out of allowance, nothing is lost or retried blindly: the state is 'waiting' with the time worth trying again, and the page waits until then.
const NEW_QUESTION_BUDGET_MS = 45_000; // no new question is started after this; one already started may take several minutes
export type ScoreState = { state: 'done' | 'running' | 'failed' | 'partial' | 'waiting'; error?: string; marked?: number; total?: number; done?: Done[]; retryAt?: number; message?: string };
export async function scoreSession(id: string): Promise<ScoreState> {
  const t0 = Date.now(); let prog: { marked: number; total: number; done: Done[] } = { marked: 0, total: 0, done: [] };
  const [s] = await q<any>(`SELECT * FROM sessions WHERE id=$1`, [id]);
  if (!s) return { state: 'failed', error: 'Session not found' };
  if (s.status === 'completed') return { state: 'done' };
  const lock = await q(`UPDATE sessions SET ended_at=COALESCE(ended_at, now()), summary = jsonb_set(COALESCE(summary,'{}') - 'scoring_error','{scoring_started}', to_jsonb(now()::text))
    WHERE id=$1 AND status='in_progress' AND (summary->>'scoring_started' IS NULL OR (summary->>'scoring_started')::timestamptz < now() - interval '6 minutes') RETURNING id`, [id]);
  if (!lock.length) return { state: 'running' };

  try {
    const cats = await q<Cat>(`SELECT key,tier,name,descriptor FROM rubric_categories WHERE active ORDER BY tier,sort`);
    const bands = await q<Band>(`SELECT score,label,description FROM rubric_bands ORDER BY score DESC`);
    const anchors = await q(`SELECT category_key,score,anchor_text FROM rubric_anchors`);
    const cfg: MasteryCfg = (await q<any>(`SELECT value FROM app_config WHERE key='mastery'`))[0].value;
    const sqs = await q<any>(`SELECT sq.*, t.title AS topic_title, qu.text, qu.kind FROM session_questions sq JOIN questions qu ON qu.id=sq.question_id JOIN topics t ON t.code=sq.topic_code
      WHERE sq.session_id=$1 AND sq.status='asked' ORDER BY sq.ord`, [id]);
    const turns = await q<Turn>(`SELECT role,text,session_question_id,ts FROM turns WHERE session_id=$1 ORDER BY client_seq`, [id]);
    const searches = await q<any>(`SELECT * FROM search_log WHERE session_id=$1`, [id]);
    if (!turns.some(t => t.role === 'candidate')) {
      await q(`UPDATE sessions SET status='abandoned', ended_at=COALESCE(ended_at,now()) WHERE id=$1`, [id]);
      return { state: 'done' };
    }

    // Each question's result is saved the moment it exists, so a timeout or crash never makes us pay for the same marking twice (rule 5).
    const cache: Record<string, any> = s.summary?.qcache ?? {};
    const failed: Record<string, any> = {};
    const snap = () => { const done = sqs.filter(x => cache[x.id]).map(x => ({ code: x.topic_code as string, title: x.topic_title as string, mean: meanOf(cache[x.id]) })); prog = { marked: done.length, total: sqs.length, done }; };
    snap();
    const G = Math.max(1, Math.floor(Number(process.env.SCORE_GROUP ?? 1))), pending = sqs.filter(x => !cache[x.id]);
    const groups = Array.from({ length: Math.ceil(pending.length / G) }, (_, i) => pending.slice(i * G, i * G + G));
    await pool(groups, Number(process.env.SCORING_CONCURRENCY ?? 1), async group => {
      if (Date.now() - t0 > NEW_QUESTION_BUDGET_MS) return; // out of time for this request: the next request carries on from the saved ones
      const rs = await scoreGroup(group, sq => turns.filter(t => t.session_question_id === sq.id), sq => searches.filter(x => x.session_question_id === sq.id), cats, bands, anchors, t0 + 270_000);
      for (let i = 0; i < group.length; i++) {
        const r = rs[i]; if (!r) continue;
        if (r.failed) { failed[group[i].id] = r; continue; } // not saved: a later request may try again
        // jsonb_set does nothing if 'qcache' does not exist yet, so create it first (without this, no result was ever saved).
        await q(`UPDATE sessions SET summary = jsonb_set(jsonb_set(COALESCE(summary,'{}'), '{qcache}', COALESCE(summary->'qcache','{}'::jsonb)), ARRAY['qcache', $2::text], $3::jsonb) WHERE id=$1`, [id, String(group[i].id), JSON.stringify(r)]); cache[group[i].id] = r;
      }
      snap();
    });
    const results = sqs.map(x => cache[x.id] ?? failed[x.id] ?? null);
    const left = results.filter(r => r == null).length;
    if (left) { await q(`UPDATE sessions SET summary = COALESCE(summary,'{}') - 'scoring_started' WHERE id=$1`, [id]); return { state: 'partial', ...prog }; }
    const seqNo = ((await q<any>(`SELECT COALESCE(max(completed_seq),0)+1 AS n FROM sessions`))[0]).n as number;
    const ctx = `Session: ${s.duration_min} min, ${sqs.length} main questions asked. Examiner correction nudges used: ${s.nudge_used}.`;
    const sessionScores = await scoreSessionLevel(cats, bands, anchors, turns, ctx, id);

    // ----- mastery (in memory first, then one transaction) -----
    const steps: [string, unknown[]][] = [];
    const tm = new Map<string, Mastery>();
    for (const r of await q<any>(`SELECT * FROM topic_mastery`)) tm.set(r.topic_code, { status: r.status, streak: r.streak, everTwo: r.ever_two_streak, timesAsked: r.times_asked, lastSeq: r.last_seq });
    const save = (code: string, m: Mastery) => steps.push([`UPDATE topic_mastery SET status=$2,streak=$3,ever_two_streak=$4,times_asked=$5,last_seq=$6 WHERE topic_code=$1`, [code, m.status, m.streak, m.everTwo, m.timesAsked, m.lastSeq]]);
    const t1keys = cats.filter(c => c.tier === 1).map(c => c.key);
    const summaryRows: any[] = [];

    sqs.forEach((sq, i) => {
      const r = results[i]; const code = sq.topic_code as string;
      let mean: number | null = null, basis: string = 'insufficient', qual: boolean | null = null, change: any = null;
      const before = tm.get(code) ?? fresh();
      if (r?.none) { mean = 1; basis = 'material'; for (const k of t1keys) steps.push([`INSERT INTO question_scores(session_question_id,category_key,score,explanation,evidence) VALUES ($1,$2,1,$3,'[]')`, [sq.id, k, 'No candidate answer was recorded for this question.']]); }
      else if (r?.failed) { for (const k of t1keys) steps.push([`INSERT INTO question_scores(session_question_id,category_key,score,explanation,evidence) VALUES ($1,$2,NULL,$3,'[]')`, [sq.id, k, 'The scoring step failed for this question, so no score was assigned.']]); }
      else {
        basis = r.basis;
        const ok = basis !== 'insufficient' && t1keys.every(k => r.scores[k]);
        for (const k of t1keys) {
          const s2 = r.scores[k];
          steps.push([`INSERT INTO question_scores(session_question_id,category_key,score,explanation,evidence) VALUES ($1,$2,$3,$4,$5)`,
            [sq.id, k, ok && s2 ? s2.score : null, ok && s2 ? s2.explanation + (s2.verified ? '' : ' (evidence quote could not be verified in the transcript)') : `Could not be assessed reliably. ${r.missing || 'The study material did not cover this and no web basis was established.'}`, JSON.stringify(ok && s2 ? s2.evidence : [])]]);
        }
        if (ok) mean = techMean(t1keys.map(k => r.scores[k].score));
      }
      if (mean != null) {
        const after = applyScore(before, mean, seqNo, cfg); tm.set(code, after); qual = mean >= cfg.qualifyingScore;
        steps.push([`INSERT INTO topic_events(topic_code,session_id,session_question_id,event,score,old_status,new_status,streak_after) VALUES ($1,$2,$3,'score',$4,$5,$6,$7)`, [code, id, sq.id, mean, before.status, after.status, after.streak]]);
        if (after.status !== before.status) { change = { from: before.status, to: after.status }; steps.push([`INSERT INTO topic_events(topic_code,session_id,session_question_id,event,old_status,new_status,streak_after) VALUES ($1,$2,$3,'status_change',$4,$5,$6)`, [code, id, sq.id, before.status, after.status, after.streak]]); }
        save(code, after);
      }
      steps.push([`UPDATE session_questions SET tech_mean=$2, qualifies=$3, basis=$4, gaps=$5, safety_errors=$6, mastery_change=$7, material=$8, guide=$9 WHERE id=$1`,
        [sq.id, mean, qual, basis, JSON.stringify(r?.gaps ?? []), JSON.stringify(r?.safety ?? []), change ? JSON.stringify(change) : null, JSON.stringify(sq.material), r?.guide ? JSON.stringify(r.guide) : null]]);
      summaryRows.push({ code, mean, change, gaps: r?.gaps ?? [], safety: r?.safety ?? [], basis });
    });
    // decay for Strong topics not asked in `decaySessions` sessions
    for (const [code, m] of tm) {
      const d = decay(m, seqNo, cfg); if (!d) continue;
      tm.set(code, d); save(code, d);
      steps.push([`INSERT INTO topic_events(topic_code,session_id,event,old_status,new_status,streak_after) VALUES ($1,$2,'decay','Strong','Improving',0)`, [code, id]]);
      summaryRows.push({ code, decayed: true });
    }
    for (const c of cats.filter(c => c.tier === 2)) {
      const v = sessionScores[c.key];
      steps.push([`INSERT INTO session_scores(session_id,category_key,score,explanation,evidence) VALUES ($1,$2,$3,$4,$5)`,
        [id, c.key, v?.score ?? null, v ? v.explanation + (v.verified ? '' : ' (evidence quote could not be verified in the transcript)') : 'The scoring step failed, so no score was assigned.', JSON.stringify(v?.evidence ?? [])]]);
    }
    const summary = {
      reinforced: summaryRows.filter(r => r.mean != null && r.mean >= cfg.qualifyingScore).map(r => r.code),
      needsWork: summaryRows.filter(r => r.mean != null && r.mean < cfg.qualifyingScore).map(r => r.code),
      notAssessed: summaryRows.filter(r => r.code && r.mean == null && !r.decayed).map(r => r.code),
      newlyStrong: summaryRows.filter(r => r.change?.to === 'Strong').map(r => r.code),
      decayed: summaryRows.filter(r => r.decayed).map(r => r.code),
      gaps: summaryRows.flatMap(r => (r.gaps ?? []).map((g: string) => ({ code: r.code, text: g }))),
      safety: summaryRows.flatMap(r => (r.safety ?? []).map((g: string) => ({ code: r.code, text: g }))),
    };
    steps.push([`UPDATE sessions SET status='completed', scored_at=now(), completed_seq=$2, summary=$3 WHERE id=$1 AND status='in_progress'`, [id, seqNo, JSON.stringify(summary)]]);
    await tx(steps);
    return { state: 'done' };
  } catch (e: any) {
    if (e instanceof AiWait) { // not a failure: keep what is marked and say when to come back
      await q(`UPDATE sessions SET summary = COALESCE(summary,'{}') - 'scoring_started' WHERE id=$1`, [id]);
      return { state: 'waiting', retryAt: e.retryAt, message: e.message, ...prog };
    }
    await q(`UPDATE sessions SET summary = jsonb_set(COALESCE(summary,'{}') - 'scoring_started','{scoring_error}', to_jsonb($2::text)) WHERE id=$1`, [id, String(e?.message ?? e).slice(0, 300)]);
    return { state: 'failed', error: String(e?.message ?? e) };
  }
}
