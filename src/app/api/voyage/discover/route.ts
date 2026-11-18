import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { companyKey, gate, logEvent } from '@/lib/voyage/core';
import { findCompanies } from '@/lib/voyage/research';

const ids = (v: unknown) => (Array.isArray(v) ? v : []).map(Number).filter(n => Number.isInteger(n) && n > 0).slice(0, 200);

export const maxDuration = 180;
export async function GET() { const g = await gate(); if (g) return g; return NextResponse.json({ candidates: await q(`SELECT * FROM voyage_candidates WHERE status='new' ORDER BY id DESC`) }); }
export async function POST(req: Request) {
  const g = await gate(); if (g) return g; const b = await req.json();
  if (b.action === 'find') { try { const r = await findCompanies(); return NextResponse.json(r, { status: r.ok ? 200 : 502 }); } catch (e: any) { return NextResponse.json({ error: String(e.message).slice(0, 300) }, { status: 500 }); } }
  // Bulk: one request for everything ticked on the list.
  if (b.action === 'dismiss_many') { await q(`UPDATE voyage_candidates SET status='dismissed' WHERE id = ANY($1) AND status='new'`, [ids(b.ids)]); return NextResponse.json({ ok: true }); }
  if (b.action === 'restore') { await q(`UPDATE voyage_candidates SET status='new' WHERE id = ANY($1) AND status='dismissed'`, [ids(b.ids)]); return NextResponse.json({ ok: true }); }
  if (b.action === 'add_many') {
    let added = 0, duplicates = 0;
    for (const c of await q<any>(`SELECT * FROM voyage_candidates WHERE id = ANY($1) AND status='new' ORDER BY id`, [ids(b.ids)])) {
      if ((await q(`SELECT 1 FROM voyage_companies WHERE name_key=$1`, [companyKey(c.name)])).length) { await q(`UPDATE voyage_candidates SET status='added' WHERE id=$1`, [c.id]); duplicates++; continue; }
      const [r] = await q<any>(`INSERT INTO voyage_companies(name,name_key,website,added_by,sources,notes) VALUES ($1,$2,$3,'discovery',$4,$5) RETURNING id`, [c.name, companyKey(c.name), c.website, JSON.stringify(c.sources ?? []), `Found by search: ${c.why ?? ''} (unverified until researched)`]);
      await q(`UPDATE voyage_candidates SET status='added' WHERE id=$1`, [c.id]); await logEvent('company', `A new port has been added to the route: ${c.name}.`, r.id); added++;
    }
    return NextResponse.json({ ok: true, added, duplicates });
  }
  const [c] = await q<any>(`SELECT * FROM voyage_candidates WHERE id=$1`, [b.id]); if (!c) return NextResponse.json({ error: 'No such candidate' }, { status: 404 });
  if (b.action === 'dismiss') { await q(`UPDATE voyage_candidates SET status='dismissed' WHERE id=$1`, [c.id]); return NextResponse.json({ ok: true }); }
  if (b.action === 'add') {
    if ((await q(`SELECT 1 FROM voyage_companies WHERE name_key=$1`, [companyKey(c.name)])).length) { await q(`UPDATE voyage_candidates SET status='added' WHERE id=$1`, [c.id]); return NextResponse.json({ error: 'Already in your list.' }, { status: 409 }); }
    const [r] = await q<any>(`INSERT INTO voyage_companies(name,name_key,website,added_by,sources,notes) VALUES ($1,$2,$3,'discovery',$4,$5) RETURNING id`, [c.name, companyKey(c.name), c.website, JSON.stringify(c.sources ?? []), `Found by search: ${c.why ?? ''} (unverified until researched)`]);
    await q(`UPDATE voyage_candidates SET status='added' WHERE id=$1`, [c.id]); await logEvent('company', `A new port has been added to the route: ${c.name}.`, r.id); return NextResponse.json({ ok: true, id: r.id });
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
