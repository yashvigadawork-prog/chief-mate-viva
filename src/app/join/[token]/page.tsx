'use client';
import { useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { Compass } from '@/components/maritime';

export default function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params); const router = useRouter();
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr('');
    const pin = String(new FormData(e.currentTarget).get('pin') ?? '').replace(/\D/g, '');
    const r = await fetch('/api/hl/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, pin }) });
    const j = await r.json();
    if (r.ok) router.replace(`/human/${j.sessionId}/examiner`); else { setErr(j.error); setBusy(false); }
  }
  return (
    <main className="chart-paper grid min-h-screen place-items-center px-5">
      <form onSubmit={go} className="w-full max-w-sm rounded-2xl border bg-white p-8 shadow-sm">
        <Compass className="size-12 text-deep" spin />
        <h1 className="mt-4 text-2xl font-semibold text-navy">You are invited to examine</h1>
        <p className="mt-1 text-sm text-muted-foreground">You will run a practice viva for a Chief Mate candidate. Enter the 6-digit PIN you were sent separately. This link works once, on the first browser that uses it.</p>
        <label htmlFor="pin" className="mt-6 block text-sm font-medium">6-digit PIN</label>
        <input id="pin" name="pin" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoFocus autoComplete="one-time-code" className="mt-1 h-12 w-full rounded-lg border bg-white px-3 text-center text-2xl tracking-[0.4em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-deep" />
        {err && <p role="alert" className="mt-2 text-sm text-destructive">{err}</p>}
        <button disabled={busy} className="mt-5 h-12 w-full rounded-lg bg-navy text-white transition-colors hover:bg-deep disabled:opacity-60">Start examining</button>
      </form>
    </main>
  );
}
