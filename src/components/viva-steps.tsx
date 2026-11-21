import { cn } from '@/lib/utils';

// "Step 2 of 3 · Details": always tells a first-time helper where they are. Three bars, the current and finished ones filled.
export function StepBar({ step, labels }: { step: number; labels: string[] }) {
  return (
    <div role="group" aria-label={`Step ${step} of ${labels.length}: ${labels[step - 1]}`}>
      <p className="text-xs font-medium uppercase tracking-[0.18em] text-brass">Step {step} of {labels.length} · {labels[step - 1]}</p>
      <div className="mt-2 flex gap-1.5" aria-hidden>{labels.map((l, i) => <span key={l} className={cn('h-1.5 flex-1 rounded-full', i < step ? 'bg-deep' : 'bg-border')} />)}</div>
    </div>
  );
}
export const SETUP_STEPS = ['How will you sit?', 'Details', 'Getting questions ready'];
