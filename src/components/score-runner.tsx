'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Compass } from '@/components/maritime';
import { Button } from '@/components/ui/button';

type Done = { code: string; title: string; mean: number | null };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// Marks the session on the server, then reloads the report. Safe to retry. Marking is a patient job: when Google is busy the server says when to
// try again, this page waits until then (keep it open), and every question already marked stays saved and shown.
export function ScoreRunner({ id, error }: { id: string; error?: string }) {
  const router = useRouter(); const started = useRef(false);
  const [err, setErr] = useState(error ?? ''); const [done, setDone] = useState<Done[]>([]); const [total, setTotal] = useState(0); const [note, setNote] = useState('');
  const run = async () => {
    setErr(''); setNote('');
    let lost = 0; // consecutive times the server could not be reached or cut the request off
    try {
      for (const end = Date.now() + 3 * 3600_000; Date.now() < end;) {
        let j: any = null;
        try { const res = await fetch(`/api/sessions/${id}/score`, { method: 'POST' }); j = await res.json().catch(() => null); } catch { /* connection dropped */ } // the platform answers in plain text when it cuts a request off
        if (!j) { // nothing is lost: marked questions are saved, so just try again a few times
          if (++lost > 6) return setErr('Could not reach the server. Check your connection, then press Try marking again. Questions already marked are kept.');
          setNote('Lost the connection to the server. Trying again in 10 seconds…'); await sleep(10_000); continue;
        }
        lost = 0;
        if (j.done) { setDone(j.done); setTotal(j.total ?? 0); }
        if (j.state === 'done') return router.refresh();
        if (j.state === 'failed') return setErr(j.error ?? 'Marking failed');
        if (j.state === 'partial') { setNote(''); continue; } // saved; ask again for the rest
        if (j.state === 'waiting') {
          const wait = j.retryAt - Date.now();
          if (wait > 20 * 60_000) return setErr(`${j.message} The ${j.marked ?? 0} questions already marked are saved. Come back then and press Try marking again.`);
          setNote(j.message); await sleep(Math.min(Math.max(wait, 5000), 10 * 60_000)); continue;
        }
        setNote(''); await sleep(4000); // another request is already marking
      }
      setErr('Marking is taking too long. Questions already marked are kept. Press Try marking again.');
    } catch (e: any) { setErr(String(e?.message ?? e)); }
  };
  useEffect(() => { if (!started.current && !error) { started.current = true; run(); } }, []); // eslint-disable-line
  return (
    <div className="grid place-items-center py-24 text-center">
      <Compass className="size-14 text-deep" spin={!err} />
      {err ? (
        <>
          <p className="mt-6 max-w-md text-sm text-destructive" role="alert">{err}</p>
          <p className="mt-2 text-sm text-muted-foreground">Your transcript is saved. Nothing was lost.</p>
          <Button className="mt-4 bg-navy" onClick={() => { started.current = true; run(); }}>Try marking again</Button>
        </>
      ) : <>
        <p className="mt-6 font-serif text-xl text-navy">Marking your session…</p>
        <p className="mt-1 max-w-md text-sm text-muted-foreground" role="status">{note || (total ? `${done.length} of ${total} questions marked. Keep this page open; it can take 10 to 20 minutes.` : 'This can take a few minutes. You can leave this page open.')}</p>
        {note && total > 0 && <p className="mt-1 text-sm text-muted-foreground">{done.length} of {total} questions are marked and saved so far.</p>}
      </>}
      {done.length > 0 && !err && (
        <ul className="mt-6 w-full max-w-md space-y-1 text-left text-sm" aria-label="Questions marked so far">
          {done.map((d, i) => <li key={i} className="flex justify-between gap-4 border-b border-border/50 py-1"><span className="truncate">{d.code} {d.title}</span><span className="tnum text-navy">{d.mean == null ? 'not assessable' : `${d.mean.toFixed(1)} / 5`}</span></li>)}
        </ul>
      )}
    </div>
  );
}
