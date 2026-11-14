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
    return NextResponse.json({ token, keyNo, model: LIVE_MODEL, durationMin: s.duration_min, total: s.main_q_target, displayMode: s.display_mode, nudgeRemaining: s.nudge_limit - s.nudge_used });
  } catch (e: any) { return NextResponse.json({ error: String(e.message) }, { status: 502 }); }
}
