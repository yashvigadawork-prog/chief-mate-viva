'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Compass } from '@/components/maritime';
import { Button } from '@/components/ui/button';

// Marks the session on the server, then reloads the report. Safe to retry.
export function ScoreRunner({ id, error }: { id: string; error?: string }) {
  const router = useRouter(); const started = useRef(false);
  const [err, setErr] = useState(error ?? ''); const [prog, setProg] = useState('');
  const run = async () => {
    setErr('');
    try {
      for (let i = 0; i < 40; i++) {
        const res = await fetch(`/api/sessions/${id}/score`, { method: 'POST' });
        const j = await res.json().catch(() => null); // the platform answers in plain text when it cuts a request off
        if (!j) return setErr('That marking request ran out of time. Questions already marked are kept. Press Try marking again.');
        if (j.state === 'done') return router.refresh();
        if (j.state === 'partial') { setProg(`${j.marked} of ${j.total} questions marked…`); continue; } // saved; ask again for the rest
        if (j.state === 'failed') return setErr(j.error ?? 'Marking failed');
        await new Promise(r => setTimeout(r, 4000)); // another request is already marking
      }
      setErr('Marking is taking too long. Try again.');
    } catch (e: any) { setErr(String(e?.message ?? e)); }
  };
  useEffect(() => { if (!started.current && !error) { started.current = true; run(); } }, []); // eslint-disable-line
  return (
    <div className="grid place-items-center py-24 text-center">
      <Compass className="size-14 text-deep" spin />
      {err ? (
        <>
          <p className="mt-6 max-w-md text-sm text-destructive" role="alert">{err}</p>
          <p className="mt-2 text-sm text-muted-foreground">Your transcript is saved. Nothing was lost.</p>
          <Button className="mt-4 bg-navy" onClick={() => { started.current = true; run(); }}>Try marking again</Button>
        </>
      ) : <><p className="mt-6 font-serif text-xl text-navy">Marking your session…</p><p className="mt-1 text-sm text-muted-foreground">{prog || 'This can take a few minutes. You can leave this page open.'}</p></>}
    </div>
  );
}
