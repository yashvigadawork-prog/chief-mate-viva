'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';

type Purpose = { label: string; worked: number; overloaded: number; refused: number; error: number; total: number; tokensIn: number; tokensOut: number };
type LogRow = { id: number; at: string; key: number | null; purpose: string; model: string | null; outcome: string; bucket: 'worked' | 'overloaded' | 'refused' | 'error'; counts: boolean; tokensIn: number | null; tokensOut: number | null; ms: number | null; note: string | null; error: string | null };
type Svc = { id: string; label: string; use: string; unit: string; noApi?: boolean; configured: boolean; account: { plan?: string; used?: number; limit?: number; remaining?: number; resets?: string } | null; accountError: string | null; today: number; month: number; failed: number; flag: { level: 'ok' | 'watch' | 'action'; why: string } };
type Data = {
  services: Svc[];
  now: { model: string; pausedUntil: number | null; paidPausedUntil: number | null; fallback: string | null; pauseLevel: number; lastWorkedAt: string | null; limit: number | null; resetAt: number; keys: { key: number; paid: boolean; counted: number; blockedUntil: number | null }[] };
  dayStart: number; purposes: Purpose[]; live: { sessions: number; tokensIn: number }; perKey: Record<string, number[]>; log: LogRow[]; shown: number; rows: number;
};

const ist = (t: number | string, secs = false) => new Date(t).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', ...(secs ? { second: '2-digit' } : {}), hour12: false });
const k = (n: number | null) => (n == null ? '–' : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
const inFuture = (ms: number) => { const m = Math.max(0, Math.round((ms - Date.now()) / 60_000)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`; };
const PILL = { worked: 'bg-emerald-50 text-emerald-800', overloaded: 'bg-amber-50 text-amber-800', refused: 'bg-red-50 text-red-800', error: 'bg-muted text-muted-foreground' };
const sel = 'min-h-9 rounded-lg border bg-white px-2 text-sm';

export function AiUsage() {
  const [open, setOpen] = useState(false); const [day, setDay] = useState(0);
  const [key, setKey] = useState(''); const [purpose, setPurpose] = useState(''); const [bucket, setBucket] = useState('');
  const [data, setData] = useState<Data | null>(null); const [err, setErr] = useState(''); const [row, setRow] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/ai-usage?day=${day}&key=${key}&purpose=${encodeURIComponent(purpose)}&bucket=${bucket}`, { cache: 'no-store' });
      const j = await r.json(); if (!r.ok) throw new Error(j.error ?? 'Could not load'); setData(j); setErr('');
    } catch (e: any) { setErr(String(e?.message ?? e)); }
  }, [day, key, purpose, bucket]);
  useEffect(() => { load(); }, [load]);

  const n = data?.now, blocked = n?.keys.filter(x => x.blockedUntil) ?? [];
  const status = !n ? 'Loading…' : n.pausedUntil ? `Paused until ${ist(n.pausedUntil)} IST` : n.keys.length && blocked.length === n.keys.length ? `All keys blocked until ${ist(Math.min(...blocked.map(b => b.blockedUntil!)))} IST` : 'Working';
  const tone = !n ? '' : n.pausedUntil || (n.keys.length && blocked.length === n.keys.length) ? PILL.overloaded : PILL.worked;
  const svc = data?.services ?? [], act = svc.filter(x => x.flag.level === 'action'), watch = svc.filter(x => x.flag.level === 'watch');
  const counted = n?.keys.reduce((t, x) => t + x.counted, 0) ?? 0, keys = n?.keys ?? [];

  return (
    <section className="mb-5 rounded-xl border bg-white" aria-label="AI usage">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left">
        <span className="font-medium text-navy">AI usage</span>
        <span className="flex items-center gap-2 text-sm">
          {n && <span className="hidden text-muted-foreground sm:inline">{counted} request{counted === 1 ? '' : 's'} counted on this model</span>}
          {(act.length > 0 || watch.length > 0) && <span className={`rounded-full px-2.5 py-0.5 text-xs ${act.length ? PILL.refused : PILL.overloaded}`}>{act.length ? 'Action: ' : 'Watch: '}{(act.length ? act : watch).map(x => x.label).join(', ')}</span>}
          <span className={`rounded-full px-2.5 py-0.5 text-xs ${tone}`}>{status}</span>
          <ChevronDown className={`size-4 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
        </span>
      </button>

      {open && (
        <div className="space-y-6 border-t px-4 py-4 text-sm">
          {err && <p role="alert" className="text-destructive">{err}</p>}
          {n && <>
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs uppercase tracking-wide text-muted-foreground">1 · Right now: {n.model} only (limits are per model)</h3>
                <button onClick={load} className="flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-muted-foreground hover:bg-muted" aria-label="Refresh"><RefreshCw className="size-3.5" />Refresh</button>
              </div>
              <p className="text-muted-foreground">
                {n.pausedUntil ? `Google said the model is overloaded. Nothing is sent until ${ist(n.pausedUntil)} IST (wait step ${n.pauseLevel + 1}). ` : 'No pause in place. '}{n.paidPausedUntil ? `The paid key is paused until ${ist(n.paidPausedUntil)} IST. ` : ''}{n.fallback ? `If ${n.model} is overloaded everywhere, ${n.fallback} answers instead. ` : ''}
                {n.lastWorkedAt ? `Last answer at ${ist(n.lastWorkedAt)} IST. ` : 'No answer yet from this model. '}
                Google's day resets at about {ist(n.resetAt)} IST, in {inFuture(n.resetAt)}.
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {keys.map(x => (
                  <div key={x.key} className="rounded-lg bg-muted/60 p-2.5">
                    <p className="text-xs font-medium">{x.paid ? `Key ${x.key} (paid)` : `Key ${x.key}`}</p>
                    <p className="font-serif text-xl text-navy">{x.counted}{n.limit && !x.paid ? <span className="text-xs text-muted-foreground"> of {n.limit}</span> : null}</p>
                    <p className="text-[11px] leading-tight text-muted-foreground">counted this Google day<br />{x.blockedUntil ? `blocked until ${ist(x.blockedUntil)} IST` : 'available'}</p>
                  </div>))}
              </div>
              {!n.limit && <p className="mt-1 text-xs text-muted-foreground">The daily limit appears here once Google states it.</p>}
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div><h3 className="text-xs uppercase tracking-wide text-muted-foreground">2 · {day ? 'Previous' : 'This'} Google day, by purpose, all models</h3><p className="text-xs text-muted-foreground">From {new Date(data!.dayStart).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST. Google's day runs 1:30 pm to 1:30 pm IST.</p></div>
                <div className="flex gap-1" role="group" aria-label="Day">
                  {['This day', 'Previous day'].map((l, i) => <button key={l} onClick={() => setDay(i)} aria-pressed={day === i} className={`min-h-9 rounded-lg border px-3 ${day === i ? 'border-deep bg-deep/10 text-navy' : 'text-muted-foreground'}`}>{l}</button>)}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="text-muted-foreground"><tr><th className="py-1.5 pr-2 font-normal">Purpose</th><th className="px-2 text-right font-normal">Worked</th><th className="px-2 text-right font-normal">Overloaded</th><th className="px-2 text-right font-normal">Refused</th><th className="px-2 text-right font-normal">Error</th><th className="pl-2 text-right font-normal">Tokens in / out</th></tr></thead>
                  <tbody>
                    {data!.purposes.map(p => <tr key={p.label} className="border-t"><td className="py-1.5 pr-2">{p.label}</td><td className="px-2 text-right">{p.worked}</td><td className="px-2 text-right">{p.overloaded}</td><td className="px-2 text-right">{p.refused}</td><td className="px-2 text-right">{p.error}</td><td className="pl-2 text-right">{k(p.tokensIn)} / {k(p.tokensOut)}</td></tr>)}
                    {!data!.purposes.length && <tr className="border-t"><td colSpan={6} className="py-2 text-muted-foreground">No requests logged for this day.</td></tr>}
                    {data!.live.sessions > 0 && <tr className="border-t text-muted-foreground"><td className="py-1.5 pr-2">Live voice (its own quota)</td><td colSpan={5} className="text-right">{data!.live.sessions} session{data!.live.sessions === 1 ? '' : 's'}, {k(data!.live.tokensIn)} tokens in</td></tr>}
                  </tbody>
                </table>
              </div>
              <p className="mb-1 mt-3 text-xs text-muted-foreground">Requests counted against Google's limit, by key, all models (worked, overloaded and error; refusals are not counted):</p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-xs">
                  <thead className="text-muted-foreground"><tr><th className="py-1.5 pr-2 font-normal">Purpose</th>{keys.map(x => <th key={x.key} className="px-2 text-right font-normal">Key {x.key}</th>)}</tr></thead>
                  <tbody>
                    {Object.entries(data!.perKey).map(([l, c]) => <tr key={l} className="border-t"><td className="py-1.5 pr-2">{l}</td>{c.map((v, i) => <td key={i} className="px-2 text-right">{v || '–'}</td>)}</tr>)}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">3 · Request log</h3>
              <div className="mb-2 flex flex-wrap gap-2">
                <select aria-label="Key" className={sel} value={key} onChange={e => setKey(e.target.value)}><option value="">All keys</option>{keys.map(x => <option key={x.key} value={x.key}>Key {x.key}</option>)}</select>
                <select aria-label="Purpose" className={sel} value={purpose} onChange={e => setPurpose(e.target.value)}><option value="">All purposes</option>{data!.purposes.map(p => <option key={p.label}>{p.label}</option>)}</select>
                <select aria-label="Outcome" className={sel} value={bucket} onChange={e => setBucket(e.target.value)}><option value="">All outcomes</option><option value="worked">Worked</option><option value="overloaded">Overloaded</option><option value="refused">Refused</option><option value="error">Error</option></select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="text-muted-foreground"><tr><th className="py-1.5 pr-2 font-normal">Time (IST)</th><th className="px-2 font-normal">Key</th><th className="px-2 font-normal">Purpose</th><th className="px-2 font-normal">Outcome</th><th className="px-2 text-right font-normal">Tokens</th><th className="pl-2 text-right font-normal">Took</th></tr></thead>
                  <tbody>
                    {data!.log.map(r => (
                      <Fragment key={r.id}>
                        <tr onClick={() => setRow(row === r.id ? null : r.id)} className="cursor-pointer border-t hover:bg-muted/40" aria-expanded={row === r.id}>
                          <td className="py-1.5 pr-2 tabular-nums">{ist(r.at, true)}</td><td className="px-2">{r.key ?? '–'}</td><td className="px-2">{r.purpose}</td>
                          <td className="px-2"><span className={`rounded-full px-2 py-0.5 ${PILL[r.bucket]}`}>{r.outcome}</span></td>
                          <td className="px-2 text-right tabular-nums">{r.tokensIn == null ? '–' : `${k(r.tokensIn)} / ${k(r.tokensOut)}`}</td><td className="pl-2 text-right tabular-nums">{r.ms == null ? '–' : r.ms >= 1000 ? `${Math.round(r.ms / 1000)} s` : `${r.ms} ms`}</td>
                        </tr>
                        {row === r.id && <tr className="bg-muted/40"><td colSpan={6} className="px-2 py-2 text-muted-foreground">
                          <p>{r.model ?? 'Unknown model'} · {r.counts ? 'counts toward the daily limit' : 'does not count toward the daily limit'}</p>
                          {r.note && <p className="mt-0.5">{r.note}</p>}{r.error && <p className="mt-0.5 break-all">Google said: {r.error}</p>}
                        </td></tr>}
                      </Fragment>))}
                    {!data!.log.length && <tr className="border-t"><td colSpan={6} className="py-2 text-muted-foreground">Nothing matches.</td></tr>}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Showing {data!.shown} of {data!.rows} requests. Worked and overloaded requests count toward Google's daily limit; refused ones do not. Requests made outside the app (tests, AI Studio) use the same allowance but are not listed.</p>
            </div>

            <div>
              <h3 className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">4 · Search and data services</h3>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="text-muted-foreground"><tr><th className="py-1.5 pr-2 font-normal">Service</th><th className="px-2 font-normal">Left</th><th className="px-2 text-right font-normal">App requests today / 30 days</th><th className="pl-2 font-normal">Status</th></tr></thead>
                  <tbody>
                    {data!.services.map(x => { const a = x.account, f = (v?: number) => (v == null ? '' : v.toLocaleString('en-IN', { maximumFractionDigits: 1 })); return (
                      <tr key={x.id} className="border-t align-top">
                        <td className="py-1.5 pr-2"><p className="font-medium">{x.label}{a?.plan ? <span className="font-normal text-muted-foreground"> · {a.plan}</span> : null}</p><p className="text-muted-foreground">{x.use}</p></td>
                        <td className="px-2 py-1.5">{!x.configured ? <span className="text-muted-foreground">No key set</span> : a?.remaining != null ? <><p>{f(a.remaining)}{a.limit ? ` of ${f(a.limit)}` : ''} {x.unit}</p>{a.resets && <p className="text-muted-foreground">resets {a.resets}</p>}</> : x.noApi ? <span className="text-muted-foreground">Not shown by the service. Check its dashboard.</span> : <span className="text-muted-foreground">Could not read{x.accountError ? ` (${x.accountError})` : ''}</span>}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{x.today} / {x.month}{x.failed ? <span className="text-destructive"> ({x.failed} failed)</span> : null}</td>
                        <td className="py-1.5 pl-2"><span className={`rounded-full px-2 py-0.5 ${x.flag.level === 'action' ? PILL.refused : x.flag.level === 'watch' ? PILL.overloaded : PILL.worked}`}>{x.flag.level === 'action' ? 'Action needed' : x.flag.level === 'watch' ? 'Watch' : 'OK'}</span>{x.flag.why && <p className="mt-0.5 text-muted-foreground">{x.flag.why}</p>}</td>
                      </tr>); })}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Balances come from each service and refresh at most every 10 minutes. Exa and TinyFish do not offer a balance, so only the app's own count and any errors show. The app's counts start from the day this was added. Reading web pages directly (company sites) has no limit.</p>
            </div>
          </>}
        </div>)}
    </section>
  );
}
