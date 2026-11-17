import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { companyKey, gate, logEvent, setStatus, STATUSES } from '@/lib/voyage/core';
import { researchCompany } from '@/lib/voyage/research';
import { evaluate, type Prefs } from '@/lib/voyage/prefs';

export const maxDuration = 120;
const prefs = async () => ((await q<any>(`SELECT data FROM voyage_prefs WHERE id=1`))[0]?.data ?? {}) as Prefs;

export async function GET(req: Request) {
  const g = await gate(); if (g) return g; const id = Number(new URL(req.url).searchParams.get('id') ?? 0);
  if (!id) return NextResponse.json({ companies: await q(`SELECT c.id, c.name, c.website, c.tier, c.ai_tier, c.ai_tier_status, c.status, c.status_at, c.warm, c.deprioritised, c.stopped, c.pref_status, c.pref_override, c.researched_at, c.added_by,
      (SELECT count(*)::int FROM voyage_contacts k WHERE k.company_id=c.id) AS contacts, (SELECT max(sent_at) FROM voyage_messages m WHERE m.company_id=c.id AND m.direction='out' AND m.status='sent') AS last_out
      FROM voyage_companies c ORDER BY c.deprioritised, COALESCE(c.tier,'9'), c.name`) });
  const [c] = await q<any>(`SELECT * FROM voyage_companies WHERE id=$1`, [id]); if (!c) return NextResponse.json({ error: 'No such company' }, { status: 404 });
  return NextResponse.json({ company: c, contacts: await q(`SELECT * FROM voyage_contacts WHERE company_id=$1 ORDER BY id`, [id]),
    people: await q(`SELECT id, name, relation FROM voyage_people WHERE company_id=$1 ORDER BY id`, [id]),
    messages: await q(`SELECT id, contact_id, channel, direction, type, to_email, subject, draft, final_body, status, created_at, sent_at, cv_id, error FROM voyage_messages WHERE company_id=$1 ORDER BY COALESCE(sent_at, created_at) DESC`, [id]),
    history: await q(`SELECT * FROM voyage_status_history WHERE company_id=$1 ORDER BY id DESC`, [id]), events: await q(`SELECT id, at, kind, text FROM voyage_log WHERE company_id=$1 AND kind IN ('research','contact','tier','company') ORDER BY id DESC LIMIT 30`, [id]), researchLog: await q(`SELECT id, at, tier_reco, tier_changed_from FROM voyage_research_log WHERE company_id=$1 ORDER BY id DESC LIMIT 10`, [id]) });
}
export async function POST(req: Request) {
  const g = await gate(); if (g) return g; const b = await req.json(); const id = Number(b.id);
  try {
    if (b.action === 'add') {
      const name = String(b.name ?? '').trim(); if (!name) return NextResponse.json({ error: 'Enter a company name.' }, { status: 400 }); const k = companyKey(name); if (!k) return NextResponse.json({ error: 'That name is not usable.' }, { status: 400 });
      const [dup] = await q<any>(`SELECT id, name FROM voyage_companies WHERE name_key=$1`, [k]); if (dup) return NextResponse.json({ error: `Already in your list as "${dup.name}".`, duplicateId: dup.id }, { status: 409 });
      const [r] = await q<any>(`INSERT INTO voyage_companies(name,name_key,website,tier,added_by,warm,notes) VALUES ($1,$2,$3,$4,'manual',$5,$6) RETURNING id`, [name, k, b.website || null, ['1', '2', '3'].includes(b.tier) ? b.tier : null, !!b.warm, b.notes || null]);
      await logEvent('company', `A new port has been added to the route: ${name}.`, r.id); return NextResponse.json({ ok: true, id: r.id });
    }
    if (!id) return NextResponse.json({ error: 'No company' }, { status: 400 });
    if (b.action === 'status') { if (!(STATUSES as readonly string[]).includes(b.status)) return NextResponse.json({ error: 'Unknown status' }, { status: 400 }); await setStatus(id, b.status, 'manual', b.notes || null); return NextResponse.json({ ok: true }); }
    if (b.action === 'tier') { const t = b.tier === '' ? null : String(b.tier); if (t && !['1', '2', '3'].includes(t)) return NextResponse.json({ error: 'Tier must be 1, 2 or 3' }, { status: 400 }); await q(`UPDATE voyage_companies SET tier=$2, tier_by='user' WHERE id=$1`, [id, t]); await logEvent('tier', `Tier set by Warren${t ? `: Tier ${t}` : ' cleared'}.`, id); return NextResponse.json({ ok: true }); }
    if (b.action === 'accept_ai_tier') { const [c] = await q<any>(`SELECT ai_tier FROM voyage_companies WHERE id=$1`, [id]); if (!c.ai_tier) return NextResponse.json({ error: 'No AI recommendation to accept.' }, { status: 400 }); await q(`UPDATE voyage_companies SET tier=ai_tier, tier_by='user (accepted AI recommendation)' WHERE id=$1`, [id]); return NextResponse.json({ ok: true }); }
    if (b.action === 'update') {
      const f = ['website', 'hq', 'category', 'notes']; const sets: string[] = []; const vals: any[] = [id];
      for (const k of f) if (k in b) { vals.push(b[k] || null); sets.push(`${k}=$${vals.length}`); }
      for (const k of ['warm', 'deprioritised', 'stopped']) if (k in b) { vals.push(!!b[k]); sets.push(`${k}=$${vals.length}`); }
      if ('pref_override' in b) { vals.push(['meets', 'fails'].includes(b.pref_override) ? b.pref_override : null); sets.push(`pref_override=$${vals.length}`); }
      if (b.fleet && typeof b.fleet === 'object') { vals.push(JSON.stringify(Object.fromEntries(Object.entries(b.fleet).filter(([, v]) => v !== '' && v != null)))); sets.push(`fleet = fleet || $${vals.length}::jsonb`); }
      if (sets.length) await q(`UPDATE voyage_companies SET ${sets.join(', ')} WHERE id=$1`, vals);
      if (b.fleet) { const [c] = await q<any>(`SELECT name, fleet, research FROM voyage_companies WHERE id=$1`, [id]); const ev = evaluate(await prefs(), c); await q(`UPDATE voyage_companies SET pref_status=$2, pref_detail=$3 WHERE id=$1`, [id, ev.status, JSON.stringify(ev.checks)]); }
      if ('stopped' in b) await logEvent('company', b.stopped ? 'Follow-ups stopped for a company.' : 'Follow-ups resumed for a company.', id); return NextResponse.json({ ok: true });
    }
    if (b.action === 'research') { const r = await researchCompany(id); return NextResponse.json(r, { status: r.ok ? 200 : 502 }); }
    if (b.action === 'delete_empty') { const [m] = await q<any>(`SELECT count(*)::int n FROM voyage_messages WHERE company_id=$1`, [id]); if (m.n) return NextResponse.json({ error: 'This company has history, so it is kept. Mark it Declined or stop follow-ups instead.' }, { status: 409 }); await q(`DELETE FROM voyage_companies WHERE id=$1`, [id]); return NextResponse.json({ ok: true }); }
  } catch (e: any) { return NextResponse.json({ error: String(e.message).slice(0, 300) }, { status: 500 }); }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
