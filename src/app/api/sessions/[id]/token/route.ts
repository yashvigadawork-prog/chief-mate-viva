import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { withKeys, LIVE_MODEL } from '@/lib/keys';
import { liveConfig, systemInstruction } from '@/lib/examiner';

export const maxDuration = 30;

// Gives the browser a short-lived, single-purpose token. The real keys and the examiner
// instructions (which include the hidden profile) never leave the server: they are locked
// inside the token.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const startAt = Number(new URL(req.url).searchParams.get('skip') ?? 0);
  const [s] = await q<any>(`SELECT s.*, p.tactics FROM sessions s JOIN examiner_profiles p ON p.key=s.profile_key WHERE s.id=$1`, [id]);
  if (!s || s.status !== 'in_progress' || s.ended_at) return NextResponse.json({ error: 'Session is not open' }, { status: 409 });
  // If the page was reloaded mid-exam (phone locked), the browser needs what was already said, so it can carry on instead of starting over.
  const said = await q<any>(`SELECT t.client_seq AS seq, t.role, t.text, t.kind, COALESCE(sq.ord, 0)::int AS ord, t.ts FROM turns t LEFT JOIN session_questions sq ON sq.id=t.session_question_id WHERE t.session_id=$1 ORDER BY t.client_seq`, [id]);
  const [{ asked }] = await q<any>(`SELECT COALESCE(max(ord), 0)::int AS asked FROM session_questions WHERE session_id=$1 AND status='asked'`, [id]);
  // The question the examiner is on, with its study material, so a rebuilt connection does not depend on the model remembering it.
  const [cur] = asked ? await q<any>(`SELECT sq.ord, qu.text, t.code || ' ' || t.title AS topic, sq.material FROM session_questions sq JOIN questions qu ON qu.id=sq.question_id JOIN topics t ON t.code=sq.topic_code WHERE sq.session_id=$1 AND sq.ord=$2`, [id, asked]) : [];
  const current = cur ? { ord: cur.ord, text: cur.text, topic: cur.topic, excerpts: ((cur.material as any[]) ?? []).slice(0, 5).map(e => ({ source: `${e.doc} ${e.pages}`, text: String(e.text).slice(0, 800) })) } : null;
  const resume = said.length || asked ? { turns: said.map(({ ts, ...t }: any) => t), startedAt: said[0]?.ts ?? s.started_at, asked, total: s.main_q_target, current } : null;
  const voice = (await q<any>(`SELECT value FROM app_config WHERE key='voice'`))[0]?.value?.name ?? 'Charon';
  try {
    const { token, keyNo } = await withKeys(async (ai, keyNo) => {
      const t = await ai.authTokens.create({ config: {
        uses: 1,
        expireTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(Date.now() + 2 * 60 * 1000).toISOString(),
        liveConnectConstraints: { model: LIVE_MODEL, config: liveConfig(systemInstruction(s, s.main_q_target, s.duration_min), voice) as any },
      } });
      return { token: t.name!, keyNo };
    }, startAt);
    return NextResponse.json({ token, keyNo, model: LIVE_MODEL, durationMin: s.duration_min, total: s.main_q_target, displayMode: s.display_mode, nudgeRemaining: s.nudge_limit - s.nudge_used, resume });
  } catch (e: any) { return NextResponse.json({ error: String(e.message) }, { status: 502 }); }
}
