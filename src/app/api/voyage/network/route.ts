import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { gate, logEvent } from '@/lib/voyage/core';
import { cleanPhone } from '@/lib/voyage/phone';
import { templateFor } from '@/lib/voyage/template';

const REL = ['shipmate', 'senior', 'batchmate', 'crewing', 'friend_family', 'other']; const ST = ['new', 'messaged', 'spoke', 'lead', 'intro', 'no_response'];
const DATE = /^\d{4}-\d{2}-\d{2}$/; const clean = (v: any, n = 200) => (String(v ?? '').trim().slice(0, n) || null);
export async function GET() {
  const g = await gate(); if (g) return g; const [p] = await q<any>(`SELECT data FROM voyage_profile WHERE id=1`);
  return NextResponse.json({ people: await q(`SELECT p.*, c.name AS company_name FROM voyage_people p LEFT JOIN voyage_companies c ON c.id=p.company_id ORDER BY p.created_at DESC, p.id DESC`),
    companies: await q(`SELECT id, name FROM voyage_companies ORDER BY name`), tpl: templateFor(p?.data ?? {}, 'tpl_network') });
}
export async function POST(req: Request) {
  const g = await gate(); if (g) return g; const b = await req.json();
  try {
    const phone = b.phone?.trim() ? cleanPhone(b.phone) : null; if (b.phone?.trim() && !phone) return NextResponse.json({ error: 'That phone number is not valid. Use 8 to 15 digits, ideally with the country code, e.g. +91 98765 43210.' }, { status: 400 });
    if (b.relation && !REL.includes(b.relation)) return NextResponse.json({ error: 'Unknown relationship' }, { status: 400 });
    const warm = async (companyId: any) => { if (companyId) await q(`UPDATE voyage_companies SET warm=true WHERE id=$1`, [Number(companyId)]); }; // knowing someone there makes it a warm approach
    if (b.action === 'add') { const name = clean(b.name, 100); if (!name) return NextResponse.json({ error: 'Enter a name.' }, { status: 400 });
      await q(`INSERT INTO voyage_people(name,relation,works_at,company_id,phone,linkedin_url,notes) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [name, b.relation ?? 'other', clean(b.works_at, 100), b.companyId ? Number(b.companyId) : null, phone?.num ?? null, clean(b.linkedin_url), clean(b.notes, 500)]); await warm(b.companyId); return NextResponse.json({ ok: true }); }
    if (b.action === 'bulk') { const names = String(b.names ?? '').split('\n').map(x => x.trim().slice(0, 100)).filter(Boolean).slice(0, 100); if (!names.length) return NextResponse.json({ error: 'Paste at least one name.' }, { status: 400 });
      for (const n of names) await q(`INSERT INTO voyage_people(name,relation) VALUES ($1,$2)`, [n, REL.includes(b.relation) ? b.relation : 'other']); return NextResponse.json({ ok: true, added: names.length }); }
    const id = Number(b.id); if (!id) return NextResponse.json({ error: 'No person' }, { status: 400 });
    if (b.action === 'edit') { const [o] = await q<any>(`SELECT * FROM voyage_people WHERE id=$1`, [id]); if (!o) return NextResponse.json({ error: 'No such person' }, { status: 404 });
      const has = (k: string) => k in b; const cid = has('companyId') ? (b.companyId ? Number(b.companyId) : null) : o.company_id;
      await q(`UPDATE voyage_people SET name=$2, relation=$3, works_at=$4, company_id=$5, phone=$6, linkedin_url=$7, offered=$8, notes=$9 WHERE id=$1`, [id, has('name') ? (clean(b.name, 100) ?? o.name) : o.name, b.relation ?? o.relation, has('works_at') ? clean(b.works_at, 100) : o.works_at, cid, has('phone') ? (phone?.num ?? null) : o.phone, has('linkedin_url') ? clean(b.linkedin_url) : o.linkedin_url, has('offered') ? clean(b.offered, 500) : o.offered, has('notes') ? clean(b.notes, 500) : o.notes]);
      if (cid && cid !== o.company_id) await warm(cid); return NextResponse.json({ ok: true }); }
    if (b.action === 'status') { if (!ST.includes(b.status)) return NextResponse.json({ error: 'Unknown status' }, { status: 400 });
      await q(`UPDATE voyage_people SET status=$2, status_at=now(), last_contacted=CASE WHEN $2<>'new' THEN now() ELSE last_contacted END WHERE id=$1 AND status<>$2`, [id, b.status]);
      if (b.status === 'lead' || b.status === 'intro') { const [p] = await q<any>(`SELECT name FROM voyage_people WHERE id=$1`, [id]); await logEvent('network', `${p?.name} ${b.status === 'lead' ? 'gave a lead' : 'made an introduction'}.`); } return NextResponse.json({ ok: true }); }
    if (b.action === 'next') { const text = clean(b.text, 200); if (!text) return NextResponse.json({ error: 'Write the next step.' }, { status: 400 }); if (!b.due || !DATE.test(b.due)) return NextResponse.json({ error: 'Pick a date for it.' }, { status: 400 });
      const [p] = await q<any>(`SELECT name FROM voyage_people WHERE id=$1`, [id]); await q(`INSERT INTO voyage_tasks(title,due,kind,href,person_id,status) VALUES ($1,$2,'network',$3,$4,'todo')`, [`${text} (${p?.name})`, b.due, `/voyage/network#p${id}`, id]); return NextResponse.json({ ok: true }); }
    if (b.action === 'delete') { await q(`DELETE FROM voyage_people WHERE id=$1`, [id]); return NextResponse.json({ ok: true }); }
  } catch (e: any) { return NextResponse.json({ error: String(e.message).slice(0, 300) }, { status: 500 }); }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
