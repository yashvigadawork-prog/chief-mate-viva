import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { q } from '@/lib/db';
import { need } from '@/lib/hl';
import { withKeys, TEXT_MODEL } from '@/lib/keys';

export const maxDuration = 120;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const parse = (t: string) => { const m = t.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } };

// AI scoring help is OFF unless the owner switches it on, needs explicit consent for the exact text shown, and sends text only (never audio).
async function anonText(id: string, ord: number | null) {
  const [h] = await q<any>(`SELECT candidate_name, examiner_name FROM hl_sessions WHERE session_id=$1`, [id]);
  const segs = await q<any>(`SELECT s.id, s.kind, s.speaker, s.transcript, s.reviewed, sq.ord FROM hl_segments s LEFT JOIN session_questions sq ON sq.id=s.session_question_id WHERE s.session_id=$1 AND ($2::int IS NULL OR sq.ord=$2) ORDER BY s.start_ms, s.id`, [id, ord]);
  const unreviewed = segs.filter(s => s.transcript && !s.reviewed).length + segs.filter(s => !s.transcript && ['answer', 'followup_a'].includes(s.kind)).length;
  const clean = (t: string) => { let x = t; for (const n of [h.candidate_name, h.examiner_name]) if (n && n.length > 1) x = x.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), n === h.candidate_name ? 'Candidate' : 'Examiner'); return x.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\+?\d[\d\s-]{7,}\d/g, '[number]'); };
  const text = segs.filter(s => s.transcript).map(s => `${s.speaker.toUpperCase()}: ${clean(s.transcript)}`).join('\n');
  const candidateText = segs.filter(s => s.speaker === 'candidate' && s.transcript).map(s => clean(s.transcript)).join(' ');
  return { text, candidateText, unreviewed };
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const b = await req.json();
  if (b.action === 'enable') { const a = await need(id, 'owner'); if ('deny' in a) return a.deny; await q(`UPDATE hl_sessions SET ai_enabled=$2 WHERE session_id=$1`, [id, !!b.on]); return NextResponse.json({ ok: true }); }
  const a = await need(id, 'examiner'); if ('deny' in a) return a.deny;
  const [h] = await q<any>(`SELECT ai_enabled, phase FROM hl_sessions WHERE session_id=$1`, [id]);
  if (!h.ai_enabled) return NextResponse.json({ error: 'AI scoring help is switched off for this viva.' }, { status: 403 });
  const ord = b.ord == null ? null : Number(b.ord);
  const t = await anonText(id, ord);
  if (!t.text) return NextResponse.json({ error: 'There is no transcript yet. Transcribe and correct it first.' }, { status: 400 });
  if (t.unreviewed) return NextResponse.json({ error: `${t.unreviewed} transcript segment(s) have not been reviewed and approved. AI suggestions need a human-verified transcript.` }, { status: 400 });
  const hash = createHash('sha256').update(t.text).digest('hex');
  if (b.action === 'preview') return NextResponse.json({ text: t.text, hash, note: 'Google will process this text if you continue. Names are replaced. No audio is sent.' });
  if (b.action !== 'send' || !b.consent || b.hash !== hash) return NextResponse.json({ error: 'Consent is needed for exactly the text that was shown.' }, { status: 400 });
  await q(`INSERT INTO hl_ai_consents(session_id,text_hash,purpose) VALUES ($1,$2,$3)`, [id, hash, ord == null ? 'tier2 estimate' : `tier1 suggestions q${ord}`]);
  try {
    if (ord != null) {
      const [sq] = await q<any>(`SELECT id, question_text, pack_snapshot FROM session_questions WHERE session_id=$1 AND ord=$2`, [id, ord]);
      const P = sq.pack_snapshot;
      const prompt = `Suggest scores for ONE question of a Chief Mate oral viva, using ONLY the approved reference pack. A human examiner decides; you only suggest.
QUESTION: ${sq.question_text}
APPROVED REFERENCE PACK:
Essential points: ${P.essential_points.map((p: any) => `[${p.id}] ${p.text}`).join(' | ')}
Regulations: ${(P.regulations ?? []).map((x: any) => x.text).join(' | ')}
Marking guidance: ${JSON.stringify(P.marking_guidance)}
TRANSCRIPT (human-verified):
${t.text}
Score each category 1-5 (5 excellent, 4 good with minor imprecision, 3 core understood but key specifics missing, 2 major gaps, 1 wrong/unsafe/no answer). Judge technical content only: do NOT penalise accent, nervousness or speaking style. For each category give the reference point you used (an id like p2 or a quoted regulation) and ONE quote copied exactly from the CANDIDATE lines (or "" if the candidate said nothing relevant).
Reply with ONLY JSON: {"technical":{"score":1,"reference_point":"","quote":"","rationale":""},"judgement":{...},"safety":{...}}`;
      let j: any = null; for (let i = 0; i < 2 && !j?.technical; i++) j = parse((await withKeys(ai => ai.models.generateContent({ model: TEXT_MODEL, contents: prompt, config: { temperature: 0.1 } }))).text ?? '');
      if (!j) return NextResponse.json({ error: 'The AI did not return suggestions. Try again.' }, { status: 502 });
      await q(`DELETE FROM hl_ai WHERE session_id=$1 AND session_question_id=$2 AND decision='pending'`, [id, sq.id]);
      for (const k of ['technical', 'judgement', 'safety']) { const s = j[k]; if (!s) continue; const sc = Math.round(+s.score); if (!(sc >= 1 && sc <= 5)) continue;
        const ok = s.quote && norm(t.candidateText).includes(norm(String(s.quote)));
        await q(`INSERT INTO hl_ai(session_id,session_question_id,category_key,score,reference_point,quote,rationale) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id, sq.id, k, sc, String(s.reference_point ?? '').slice(0, 300), ok ? String(s.quote).slice(0, 500) : null, String(s.rationale ?? '').slice(0, 800) + (ok || !s.quote ? '' : ' (the quoted passage could not be found in the transcript)')]); }
    } else {
      const cats = await q<any>(`SELECT key, name, descriptor FROM rubric_categories WHERE active AND tier=2 ORDER BY sort`);
      const prompt = `Estimate the HOLISTIC delivery of a whole Chief Mate practice viva from this human-verified transcript text only (you cannot hear tone). A human decides; you only estimate. Categories (1-5): ${cats.map((c: any) => `${c.key}: ${c.name} - ${c.descriptor}`).join(' | ')}.
For each give a short rationale and ONE exact quote from the CANDIDATE lines.
TRANSCRIPT:\n${t.text}
Reply with ONLY JSON: {${cats.map((c: any) => `"${c.key}":{"score":1,"quote":"","rationale":""}`).join(',')}}`;
      const j = parse((await withKeys(ai => ai.models.generateContent({ model: TEXT_MODEL, contents: prompt, config: { temperature: 0.1 } }))).text ?? '');
      if (!j) return NextResponse.json({ error: 'The AI did not return an estimate. Try again.' }, { status: 502 });
      await q(`DELETE FROM hl_ai WHERE session_id=$1 AND session_question_id IS NULL AND decision='pending'`, [id]);
      for (const c of cats) { const s = j[c.key]; const sc = Math.round(+s?.score); if (!(sc >= 1 && sc <= 5)) continue; const ok = s.quote && norm(t.candidateText).includes(norm(String(s.quote)));
        await q(`INSERT INTO hl_ai(session_id,session_question_id,category_key,score,reference_point,quote,rationale) VALUES ($1,NULL,$2,$3,'unconfirmed estimate',$4,$5)`, [id, c.key, sc, ok ? String(s.quote).slice(0, 500) : null, String(s.rationale ?? '').slice(0, 800)]); }
    }
  } catch (e: any) { return NextResponse.json({ error: String(e?.message ?? e).slice(0, 200) }, { status: 502 }); }
  return NextResponse.json({ ok: true });
}
