import { NextResponse } from 'next/server';
import { q, tx } from '@/lib/db';
import { planSession } from '@/lib/select';
import { searchAhead } from '@/lib/search-ahead';

export const maxDuration = 60;

export async function POST(req: Request) {
  const b = await req.json();
  const duration = Number(b.duration), ratio = Number(b.newRatio), mode = b.displayMode;
  const cfg = (await q<any>(`SELECT value FROM app_config WHERE key='sessionTypes'`))[0].value;
  if (!cfg[duration] || !(ratio >= 0 && ratio <= 100) || !['minimal', 'full'].includes(mode))
    return NextResponse.json({ error: 'Bad session settings' }, { status: 400 });
  const target = cfg[duration].mainQuestions as number;
  const profiles = await q<{ key: string }>(`SELECT key FROM examiner_profiles WHERE active`);
  if (!profiles.length) return NextResponse.json({ error: 'No examiner profiles' }, { status: 500 });
  const profile = profiles[Math.floor(Math.random() * profiles.length)].key; // hidden from the browser
  const { planned, repeatShortfall } = await planSession(target, ratio);
  const [row] = await q<{ id: string }>(
    `INSERT INTO sessions(duration_min,main_q_target,new_ratio,display_mode,profile_key,summary,is_test) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [duration, target, ratio, mode, profile, JSON.stringify({ repeatShortfall }), !!b.test]);
  await tx(planned.map((p, i) => [
    `INSERT INTO session_questions(session_id,ord,question_id,topic_code,is_repeat,times_asked_before,material,material_quality) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [row.id, i + 1, p.question_id, p.topic_code, p.is_repeat, p.times_asked_before, JSON.stringify(p.retrieval.excerpts), p.retrieval.quality]]));
  await searchAhead(row.id).catch(() => {}); // web facts for questions the study material does not cover; never stops the exam from starting
  return NextResponse.json({ id: row.id });
}
