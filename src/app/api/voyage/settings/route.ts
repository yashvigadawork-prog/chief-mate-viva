import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { gate, logEvent } from '@/lib/voyage/core';
import { reevaluateAll, type Prefs } from '@/lib/voyage/prefs';
import { usage } from '@/lib/voyage/providers';
import { status as gmailStatus } from '@/lib/voyage/gmail';

export async function GET() {
  const g = await gate(); if (g) return g;
  const [p] = await q<any>(`SELECT data FROM voyage_profile WHERE id=1`); const [pr] = await q<any>(`SELECT data, updated_at FROM voyage_prefs WHERE id=1`);
  const [cv] = await q<any>(`SELECT id, version, filename, bytes, sha256, uploaded_at FROM voyage_cv WHERE is_current ORDER BY id DESC LIMIT 1`);
  const hist = await q(`SELECT id, changed_at, before, after, summary FROM voyage_pref_history ORDER BY id DESC LIMIT 20`);
  return NextResponse.json({ profile: p?.data ?? {}, prefs: pr?.data ?? {}, prefsUpdated: pr?.updated_at ?? null, cv: cv ?? null, history: hist, gmail: await gmailStatus(), usage: await usage(),
    keys: { apollo: !!process.env.APOLLO_API_KEY, hunter: !!process.env.HUNTER_API_KEY }, supplied: ['8+ years of sea experience', 'Bulk carriers, container vessels, oil and chemical tankers', 'Second Mate Foreign-Going CoC, MMD Mumbai', 'Chief Mate written examinations passed; viva in preparation', 'Immediately available', 'Target role: Second Officer (bulk carriers and container ships). Fixed until a Chief Officer CoC is obtained.'] });
}
export async function POST(req: Request) {
  const g = await gate(); if (g) return g; const b = await req.json();
  if (b.profile) { const clean: any = {}; for (const k of ['full_name', 'phone', 'email', 'cdc_status', 'extra_background']) if (b.profile[k] != null) clean[k] = String(b.profile[k]).slice(0, 2000); await q(`INSERT INTO voyage_profile(id,data) VALUES (1,$1) ON CONFLICT (id) DO UPDATE SET data=$1, updated_at=now()`, [JSON.stringify(clean)]); await logEvent('settings', 'Profile updated.'); return NextResponse.json({ ok: true }); }
  if (b.prefs) {
    const n = (v: any) => (v === '' || v == null ? undefined : Number(v)); const list = (v: any) => (Array.isArray(v) ? v : String(v ?? '').split(',')).map((x: string) => x.trim()).filter(Boolean);
    const after: Prefs = { min_salary: n(b.prefs.min_salary), currency: b.prefs.currency?.trim() || undefined, contract_months: n(b.prefs.contract_months), leave_ratio: b.prefs.leave_ratio?.trim() || undefined, trading_area: b.prefs.trading_area?.trim() || undefined, max_vessel_age: n(b.prefs.max_vessel_age), avoid_companies: list(b.prefs.avoid_companies), avoid_flags: list(b.prefs.avoid_flags), other: b.prefs.other?.trim() || undefined };
    const [old] = await q<any>(`SELECT data FROM voyage_prefs WHERE id=1`); const r = await reevaluateAll(after);
    await q(`INSERT INTO voyage_prefs(id,data) VALUES (1,$1) ON CONFLICT (id) DO UPDATE SET data=$1, updated_at=now()`, [JSON.stringify(after)]);
    await q(`INSERT INTO voyage_pref_history(before,after,summary) VALUES ($1,$2,$3)`, [JSON.stringify(old?.data ?? {}), JSON.stringify(after), JSON.stringify(r)]);
    await logEvent('settings', `Preferences changed; ${r.total} companies re-checked (${r.count.meets} meet, ${r.count.fails} do not, ${r.count.unknown} cannot be verified yet).`); return NextResponse.json({ ok: true, ...r });
  }
  return NextResponse.json({ error: 'Nothing to save' }, { status: 400 });
}
