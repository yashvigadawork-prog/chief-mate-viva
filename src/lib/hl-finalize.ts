import { q, tx } from './db';
import { applyScore, decay, fresh, techMean, type Mastery, type MasteryCfg } from './mastery';

// Turns a reviewed human-led viva into permanent records and feeds the SAME mastery system as AI sessions.
// Only scores the human examiner confirmed count. Runs once (a reopened or re-submitted session is not counted twice).
export async function finalizeHuman(id: string): Promise<{ ok: boolean; error?: string }> {
  const lock = await q(`UPDATE sessions SET summary=jsonb_set(COALESCE(summary,'{}'),'{finalizing}','true') WHERE id=$1 AND mode='human' AND status='in_progress' AND (summary->>'finalizing') IS NULL RETURNING id`, [id]);
  if (!lock.length) return { ok: false, error: 'Already completed or being completed.' };
  try {
    const cfg: MasteryCfg = (await q<any>(`SELECT value FROM app_config WHERE key='mastery'`))[0].value;
    const t1 = (await q<any>(`SELECT key FROM rubric_categories WHERE active AND tier=1`)).map(r => r.key);
    const sqs = await q<any>(`SELECT sq.id, sq.ord, sq.topic_code, sq.pack_snapshot, sq.checklist FROM session_questions sq WHERE sq.session_id=$1 AND sq.status='asked' ORDER BY sq.ord`, [id]);
    const scored = await q<any>(`SELECT qs.session_question_id, qs.category_key, qs.score FROM question_scores qs JOIN session_questions sq ON sq.id=qs.session_question_id WHERE sq.session_id=$1 AND qs.score IS NOT NULL`, [id]);
    const seqNo = (await q<any>(`SELECT COALESCE(max(completed_seq),0)+1 AS n FROM sessions`))[0].n as number;
    const tm = new Map<string, Mastery>();
    for (const r of await q<any>(`SELECT * FROM topic_mastery`)) tm.set(r.topic_code, { status: r.status, streak: r.streak, everTwo: r.ever_two_streak, timesAsked: r.times_asked, lastSeq: r.last_seq });
    const steps: [string, unknown[]][] = []; const rows: any[] = [];
    const save = (c: string, m: Mastery) => steps.push([`UPDATE topic_mastery SET status=$2,streak=$3,ever_two_streak=$4,times_asked=$5,last_seq=$6 WHERE topic_code=$1`, [c, m.status, m.streak, m.everTwo, m.timesAsked, m.lastSeq]]);
    for (const sq of sqs) {
      const mine = scored.filter(x => x.session_question_id === sq.id); let mean: number | null = null, change: any = null, qual: boolean | null = null;
      const gaps = (sq.pack_snapshot?.essential_points ?? []).filter((p: any) => !sq.checklist.includes(p.id)).map((p: any) => p.text);
      if (t1.every(k => mine.some(m => m.category_key === k))) {
        mean = techMean(t1.map(k => mine.find(m => m.category_key === k).score)); const before = tm.get(sq.topic_code) ?? fresh(); const after = applyScore(before, mean, seqNo, cfg); tm.set(sq.topic_code, after); qual = mean >= cfg.qualifyingScore;
        steps.push([`INSERT INTO topic_events(topic_code,session_id,session_question_id,event,score,old_status,new_status,streak_after) VALUES ($1,$2,$3,'score',$4,$5,$6,$7)`, [sq.topic_code, id, sq.id, mean, before.status, after.status, after.streak]]);
        if (after.status !== before.status) { change = { from: before.status, to: after.status }; steps.push([`INSERT INTO topic_events(topic_code,session_id,session_question_id,event,old_status,new_status,streak_after) VALUES ($1,$2,$3,'status_change',$4,$5,$6)`, [sq.topic_code, id, sq.id, before.status, after.status, after.streak]]); }
        save(sq.topic_code, after);
      }
      steps.push([`UPDATE session_questions SET tech_mean=$2, qualifies=$3, mastery_change=$4, gaps=$5 WHERE id=$1`, [sq.id, mean, qual, change ? JSON.stringify(change) : null, JSON.stringify(gaps)]]);
      rows.push({ code: sq.topic_code, mean, change, gaps });
    }
    for (const [code, m] of tm) { const d = decay(m, seqNo, cfg); if (!d) continue; tm.set(code, d); save(code, d); steps.push([`INSERT INTO topic_events(topic_code,session_id,event,old_status,new_status,streak_after) VALUES ($1,$2,'decay','Strong','Improving',0)`, [code, id]]); rows.push({ code, decayed: true }); }
    const summary = {
      mode: 'human',
      reinforced: rows.filter(r => r.mean != null && r.mean >= cfg.qualifyingScore).map(r => r.code), needsWork: rows.filter(r => r.mean != null && r.mean < cfg.qualifyingScore).map(r => r.code),
      notAssessed: rows.filter(r => r.code && r.mean == null && !r.decayed).map(r => r.code), newlyStrong: rows.filter(r => r.change?.to === 'Strong').map(r => r.code), decayed: rows.filter(r => r.decayed).map(r => r.code),
      gaps: rows.flatMap(r => (r.gaps ?? []).map((g: string) => ({ code: r.code, text: `Essential point not shown: ${g}` }))), safety: [],
    };
    steps.push([`UPDATE sessions SET status='completed', scored_at=now(), completed_seq=$2, summary=$3 WHERE id=$1 AND status='in_progress'`, [id, seqNo, JSON.stringify(summary)]]);
    steps.push([`UPDATE hl_sessions SET phase='done' WHERE session_id=$1`, [id]]);
    await tx(steps); return { ok: true };
  } catch (e: any) { await q(`UPDATE sessions SET summary = COALESCE(summary,'{}') - 'finalizing' WHERE id=$1`, [id]); return { ok: false, error: String(e?.message ?? e) }; }
}
