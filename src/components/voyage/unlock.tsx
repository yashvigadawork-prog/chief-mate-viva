'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ship } from 'lucide-react';

export function Unlock({ isSet }: { isSet: boolean }) {
  const r = useRouter(); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent<HTMLFormElement>) { e.preventDefault(); setBusy(true); setErr(''); const f = new FormData(e.currentTarget); const pw = String(f.get('pw') ?? '');
    if (!isSet && pw !== String(f.get('pw2') ?? '')) { setErr('The two passwords do not match.'); setBusy(false); return; }
    const res = await fetch('/api/voyage/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: isSet ? 'unlock' : 'set', password: pw }) }); const j = await res.json();
    if (res.ok) { r.replace('/voyage'); r.refresh(); } else { setErr(j.error); setBusy(false); } }
  return (
    <main className="grid min-h-screen place-items-center px-5">
      <form onSubmit={go} className="v-card w-full max-w-sm p-8">
        <Ship className="bob size-12 text-[#0fb5ae]" /><h1 className="mt-3 text-3xl">VOYAGE</h1>
        <p className="mt-1 text-sm text-[#4c7a94]">{isSet ? 'Enter the VOYAGE password to continue. This is separate from the app password.' : 'First time here. Create your own VOYAGE password (at least 10 characters). Only you should know it.'}</p>
        <label className="mt-5 block text-sm font-semibold" htmlFor="pw">{isSet ? 'VOYAGE password' : 'New password'}</label><input id="pw" name="pw" type="password" required minLength={isSet ? 1 : 10} autoFocus autoComplete={isSet ? 'current-password' : 'new-password'} />
        {!isSet && <><label className="mt-3 block text-sm font-semibold" htmlFor="pw2">Repeat it</label><input id="pw2" name="pw2" type="password" required minLength={10} autoComplete="new-password" /></>}
        {err && <p role="alert" className="mt-2 text-sm text-red-600">{err}</p>}
        <button disabled={busy} className="v-btn coral mt-5 w-full justify-center">{isSet ? 'Set sail' : 'Create password'}</button>
      </form>
    </main>
  );
}
