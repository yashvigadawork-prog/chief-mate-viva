import { NextResponse } from 'next/server';
import { q, tx } from '@/lib/db';
import { planSession } from '@/lib/select';
import { isOwner } from '@/lib/hl';

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!(await isOwner())) return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  const b = await req.json();
  const duration = Number(b.duration), ratio = Number(b.newRatio);
  const cfg = (await q<any>(`SELECT value FROM app_config WHERE key='sessionTypes'`))[0].value;
  if (!cfg[duration] || !(ratio >= 0 && ratio <= 100) || !['one', 'two', 'remote'].includes(b.arrangement)) return NextResponse.json({ error: 'Bad settings' }, { status: 400 });
  const target = cfg[duration].mainQuestions as number;
  const ret = Math.min(3650, Math.max(1, Number(b.retentionDays) || 90));
  const { planned } = await planSession(target, ratio);
  const [row] = await q<{ id: string }>(`INSERT INTO sessions(mode,duration_min,main_q_target,new_ratio,summary) VALUES ('human',$1,$2,$3,'{}') RETURNING id`, [duration, target, ratio]);
  await q(`INSERT INTO hl_sessions(session_id,arrangement,candidate_name,examiner_name,retention_days) VALUES ($1,$2,$3,$4,$5)`,
    [row.id, b.arrangement, String(b.candidateName || 'Candidate').slice(0, 60), String(b.examinerName || 'Examiner').slice(0, 60), ret]);
  await tx(planned.map((p, i) => [`INSERT INTO session_questions(session_id,ord,question_id,topic_code,is_repeat,times_asked_before,question_text,question_version) VALUES ($1,$2,$3,$4,$5,$6,$7,(SELECT version FROM questions WHERE id=$3))`,
    [row.id, i + 1, p.question_id, p.topic_code, p.is_repeat, p.times_asked_before, p.text]]));
  return NextResponse.json({ id: row.id });
}
