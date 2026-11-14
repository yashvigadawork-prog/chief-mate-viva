import { PageTitle } from '@/components/maritime';
import { TranscriptionCheck } from '@/components/transcription-check';
export default function Check() {
  return (<><PageTitle eyebrow="Human-led viva" title="Check on-device transcription" />
    <p className="mb-4 max-w-3xl text-sm text-muted-foreground">Go / no-go: at least 90% of words right (including maritime terms), 3 minutes of speech transcribed in under 90 seconds, no frozen page, and a sensible model download. Test it with your own voice before relying on it.</p><TranscriptionCheck /></>);
}
