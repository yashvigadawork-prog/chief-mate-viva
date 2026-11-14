'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Compass } from '@/components/maritime';

export default function Login() {
  const router = useRouter();
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr('');
    const passcode = new FormData(e.currentTarget).get('passcode');
    const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passcode }) });
    if (r.ok) { router.replace('/'); router.refresh(); } else { setErr('That passcode is not right.'); setBusy(false); }
  }
  return (
    <main className="chart-paper grid min-h-screen place-items-center px-5">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border bg-white p-8 shadow-sm">
        <Compass className="size-12 text-deep" spin />
        <h1 className="mt-4 text-2xl font-semibold text-navy">Chief Mate F2 viva</h1>
        <p className="mt-1 text-sm text-muted-foreground">Private practice app. Enter your passcode.</p>
        <label htmlFor="passcode" className="mt-6 block text-sm font-medium">Passcode</label>
        <input id="passcode" name="passcode" type="password" autoComplete="current-password" required autoFocus className="mt-1 h-12 w-full rounded-lg border bg-white px-3 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-deep" />
        {err && <p role="alert" className="mt-2 text-sm text-destructive">{err}</p>}
        <button disabled={busy} className="mt-5 h-12 w-full rounded-lg bg-navy text-white transition-colors hover:bg-deep disabled:opacity-60">Enter</button>
      </form>
    </main>
  );
}
