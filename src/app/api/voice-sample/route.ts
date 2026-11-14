import { NextResponse } from 'next/server';
import { Modality } from '@google/genai';
import { withKeys, LIVE_MODEL } from '@/lib/keys';
import { PERSONA, VOICE_NAMES } from '@/lib/voices';

export async function GET(req: Request) {
  const voice = new URL(req.url).searchParams.get('voice') ?? '';
  if (!VOICE_NAMES.includes(voice)) return NextResponse.json({ error: 'Unknown voice' }, { status: 400 });
  try {
    const token = await withKeys(async ai => (await ai.authTokens.create({ config: { uses: 1, expireTime: new Date(Date.now() + 10 * 60 * 1000).toISOString(), newSessionExpireTime: new Date(Date.now() + 90 * 1000).toISOString(),
      liveConnectConstraints: { model: LIVE_MODEL, config: { responseModalities: [Modality.AUDIO], systemInstruction: PERSONA, speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } }, languageCode: 'en-IN' } } as any } } })).name!);
    return NextResponse.json({ token, model: LIVE_MODEL });
  } catch (e: any) { return NextResponse.json({ error: String(e.message) }, { status: 502 }); }
}
