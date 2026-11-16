import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { gate } from '@/lib/voyage/core';
import { status as gmailStatus } from '@/lib/voyage/gmail';
import { ITEMS } from '@/lib/voyage/guide';

// Auto items come from real records. Manual ticks and the "show again" flag are kept in the profile row.
export async function GET() {
  const g = await gate(); if (g) return g;
  const [p] = await q<any>(`SELECT data FROM voyage_profile WHERE id=1`); const d = p?.data ?? {};
  const [pr] = await q<any>(`SELECT data FROM voyage_prefs WHERE id=1`);
  const [s] = await q<any>(`SELECT
    EXISTS (SELECT 1 FROM voyage_cv) AS cv,
    EXISTS (SELECT 1 FROM voyage_companies WHERE researched_at IS NOT NULL) AS research,
    EXISTS (SELECT 1 FROM voyage_contacts) AS contact,
    EXISTS (SELECT 1 FROM voyage_messages WHERE channel='email' AND direction='out' AND status='sent') AS sent`);
  const filled = (v: any) => Array.isArray(v) ? v.length > 0 : v != null && v !== '';
  const auto = { cv: s.cv, gmail: !!(await gmailStatus()).connected, prefs: Object.values(pr?.data ?? {}).some(filled), hunter: !!process.env.HUNTER_API_KEY, research: s.research, contact: s.contact, sent: s.sent };
  // Highest-priority company where each task can be done next (New, not stopped, not parked; tier 1 first).
  const pick = async (cond: string) => (await q<any>(`SELECT c.id FROM voyage_companies c WHERE c.status='New' AND NOT c.stopped AND NOT c.deprioritised AND ${cond} ORDER BY COALESCE(c.tier,'9'), c.id LIMIT 1`))[0]?.id ?? null;
  const targets: Record<string, number | null> = { research: await pick('c.researched_at IS NULL'), contact: await pick('NOT EXISTS (SELECT 1 FROM voyage_contacts k WHERE k.company_id=c.id)'), sent: await pick(`EXISTS (SELECT 1 FROM voyage_contacts k WHERE k.company_id=c.id AND k.email IS NOT NULL AND k.email_status<>'guessed')`) };
  targets.sent ??= targets.contact;
  return NextResponse.json({ auto, targets, manual: String(d.guide_ticks ?? '').split(',').filter(Boolean), show: d.guide_show === '1' });
}

export async function POST(req: Request) {
  const g = await gate(); if (g) return g; const b = await req.json(); const patch: Record<string, string> = {};
  if (typeof b.tick === 'string') {
    const item = ITEMS.find(i => i.id === b.tick && !i.auto); if (!item) return NextResponse.json({ error: 'That item ticks itself.' }, { status: 400 });
    const [p] = await q<any>(`SELECT data FROM voyage_profile WHERE id=1`); const cur = new Set(String(p?.data?.guide_ticks ?? '').split(',').filter(Boolean));
    if (b.on) cur.add(item.id); else cur.delete(item.id); patch.guide_ticks = [...cur].join(',');
  }
  if (typeof b.show === 'boolean') patch.guide_show = b.show ? '1' : '';
  if (!Object.keys(patch).length) return NextResponse.json({ error: 'Nothing to change.' }, { status: 400 });
  await q(`INSERT INTO voyage_profile(id,data) VALUES (1,$1) ON CONFLICT (id) DO UPDATE SET data=COALESCE(voyage_profile.data,'{}'::jsonb) || $1::jsonb, updated_at=now()`, [JSON.stringify(patch)]);
  return NextResponse.json({ ok: true });
}
