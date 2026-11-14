import { NextResponse } from 'next/server';
import { q, tx } from '@/lib/db';
import { need } from '@/lib/hl';

// Final scores are entered by the HUMAN examiner. An AI suggestion is only ever stored beside them in hl_ai.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'examiner'); if ('deny' in a) return a.deny;
  const [sess] = await q<any>(`SELECT status FROM sessions WHERE id=$1`, [id]); if (sess.status === 'completed') return NextResponse.json({ error: 'This viva is completed and locked.' }, { status: 409 });
  const b = await req.json();
  const cats = await q<any>(`SELECT key, tier FROM rubric_categories WHERE active`);
  const valid = (v: any) => Number.isInteger(+v) && +v >= 1 && +v <= 5;
  const steps: [string, unknown[]][] = [];
  if (b.kind === 'tier1') {
    const [sq] = await q<any>(`SELECT id FROM session_questions WHERE session_id=$1 AND ord=$2 AND status='asked'`, [id, b.ord]); if (!sq) return NextResponse.json({ error: 'Question not asked' }, { status: 400 });
    const t1 = cats.filter((c: any) => c.tier === 1);
    for (const c of t1) {
      if (!valid(b.scores?.[c.key])) return NextResponse.json({ error: 'Give all three scores a value from 1 to 5.' }, { status: 400 });
      steps.push([`INSERT INTO question_scores(session_question_id,category_key,score,explanation,evidence) VALUES ($1,$2,$3,$4,'[]') ON CONFLICT (session_question_id,category_key) DO UPDATE SET score=$3, explanation=$4`, [sq.id, c.key, +b.scores[c.key], String(b.reasons?.[c.key] || b.comment || 'Scored by the examiner').slice(0, 1000)]]);
      // record whether a pending AI suggestion was accepted or overridden (with the reason)
      steps.push([`UPDATE hl_ai SET decision=CASE WHEN score=$4 THEN 'accepted' ELSE 'overridden' END, final_score=$4, override_reason=CASE WHEN score=$4 THEN NULL ELSE $5 END WHERE session_id=$1 AND session_question_id=$2 AND category_key=$3 AND decision='pending'`, [id, sq.id, c.key, +b.scores[c.key], String(b.reasons?.[c.key] ?? '').slice(0, 500) || null]]);
    }
    steps.push([`UPDATE session_questions SET examiner_comment=COALESCE($2, examiner_comment) WHERE id=$1`, [sq.id, b.comment ?? null]]);
  } else if (b.kind === 'tier2') {
    for (const c of cats.filter((c: any) => c.tier === 2)) {
      if (!valid(b.scores?.[c.key])) return NextResponse.json({ error: 'Give all five scores a value from 1 to 5.' }, { status: 400 });
      steps.push([`INSERT INTO session_scores(session_id,category_key,score,explanation,evidence,human_confirmed) VALUES ($1,$2,$3,$4,'[]',true) ON CONFLICT (session_id,category_key) DO UPDATE SET score=$3, explanation=$4, human_confirmed=true`, [id, c.key, +b.scores[c.key], String(b.reasons?.[c.key] || 'Scored by the examiner').slice(0, 1000)]]);
      steps.push([`UPDATE hl_ai SET decision=CASE WHEN score=$3 THEN 'accepted' ELSE 'overridden' END, final_score=$3, override_reason=CASE WHEN score=$3 THEN NULL ELSE $4 END WHERE session_id=$1 AND session_question_id IS NULL AND category_key=$2 AND decision='pending'`, [id, c.key, +b.scores[c.key], String(b.reasons?.[c.key] ?? '').slice(0, 500) || null]]);
    }
    steps.push([`UPDATE sessions SET overall_comment=$2 WHERE id=$1`, [id, String(b.comment ?? '').slice(0, 3000)]]);
  } else return NextResponse.json({ error: 'Unknown kind' }, { status: 400 });
  await tx(steps); return NextResponse.json({ ok: true });
}
