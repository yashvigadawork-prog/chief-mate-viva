import { cn } from '@/lib/utils';

// Compass-rose mark used as the logo and in the navigation.
export function Compass({ className, spin = false }: { className?: string; spin?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-6', className)} fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <circle cx="16" cy="16" r="13" opacity=".55" />
      <g className={spin ? 'origin-center motion-safe:animate-[spin_40s_linear_infinite]' : ''} style={{ transformOrigin: '16px 16px' }}>
        <path d="M16 4l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="currentColor" fillOpacity=".12" />
      </g>
      <circle cx="16" cy="16" r="1.6" fill="currentColor" />
    </svg>
  );
}

// Thin wave line used instead of a plain rule.
export function Wave({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 8" preserveAspectRatio="none" className={cn('h-2 w-full text-deep/40', className)} aria-hidden>
      <path d="M0 4 Q10 0 20 4 T40 4 T60 4 T80 4 T100 4 T120 4 T140 4 T160 4 T180 4 T200 4 T220 4 T240 4" fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function PageTitle({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6">
      {eyebrow && <p className="text-xs font-medium uppercase tracking-[0.18em] text-brass">{eyebrow}</p>}
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-semibold text-navy sm:text-4xl">{title}</h1>
        {children}
      </div>
      <Wave className="mt-3" />
    </header>
  );
}
