import { q } from '@/lib/db';
import { PageTitle } from '@/components/maritime';
import { VoiceSampler } from '@/components/voice-sampler';

export const dynamic = 'force-dynamic';

export default async function Voices() {
  const cur = (await q<any>(`SELECT value FROM app_config WHERE key='voice'`))[0]?.value?.name ?? 'Charon';
  return (<><PageTitle eyebrow="Examiner" title="Choose the examiner's voice" />
    <p className="mb-6 max-w-2xl text-sm text-muted-foreground">Each voice speaks the same lines with an Indian-English accent setting. Google does not label gender or accent, so choose by ear. Use headphones. Your choice applies from the next session.</p>
    <VoiceSampler current={cur} /></>);
}
