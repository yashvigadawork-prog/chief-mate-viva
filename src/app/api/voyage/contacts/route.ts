import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { gate } from '@/lib/voyage/core';
import { cleanPhone } from '@/lib/voyage/phone';
import { classify } from '@/lib/voyage/relevance';
import { hunterBalance, hunterSearch, hunterVerify, usage, websiteContacts } from '@/lib/voyage/providers';

export const maxDuration = 120;
const BAD_PHONE = 'That phone number is not valid. Use 8 to 15 digits, ideally with the country code, e.g. +91 98765 43210.';
const ST = ['verified', 'reported', 'unverified', 'guessed', 'none'];
export async function POST(req: Request) {
  const g = await gate(); if (g) return g; const b = await req.json();
  try {
    if (b.action === 'add') { const e = b.email?.trim() || null; if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return NextResponse.json({ error: 'That email address is not valid.' }, { status: 400 });
      const sure = b.purpose_pick === 'india_recruitment'; const ph = b.phone?.trim() ? cleanPhone(b.phone) : null; if (b.phone?.trim() && !ph) return NextResponse.json({ error: BAD_PHONE }, { status: 400 });
      if (!e && !ph && !b.name?.trim() && !b.linkedin_url?.trim()) return NextResponse.json({ error: 'Enter at least a name, an email or a phone number.' }, { status: 400 });
      await q(`INSERT INTO voyage_contacts(company_id,name,position,email,email_status,email_source,linkedin_url,source,notes,phone,phone_source,purpose,region,confirmed,evidence) VALUES ($1,$2,$3,$4,$5,$6,$7,'added by Warren',$8,$9,$10,$11,$12,$13,$14)`, [b.companyId, b.name || null, b.position || null, e, e ? (ST.includes(b.email_status) ? b.email_status : 'unverified') : 'none', e ? 'entered by Warren' : null, b.linkedin_url || null, b.notes || null, ph?.num ?? null, ph ? 'added by Warren' : null, sure ? 'recruitment' : 'unknown', sure ? 'india' : 'unknown', sure, sure ? 'Warren is sure this is for Indian officer recruitment.' : null]); return NextResponse.json({ ok: true }); }
    // Warren's own word on what a contact is for. It overrides the automatic label, and can be undone.
    if (b.action === 'confirm') { const st = b.state;
      if (st === 'india_recruitment') await q(`UPDATE voyage_contacts SET purpose='recruitment', region='india', confirmed=true WHERE id=$1`, [b.id]);
      else if (st === 'not_useful') await q(`UPDATE voyage_contacts SET purpose='not_recruitment', confirmed=false WHERE id=$1`, [b.id]);
      else if (st === 'clear') { const [k] = await q<any>(`SELECT * FROM voyage_contacts WHERE id=$1`, [b.id]); if (!k) return NextResponse.json({ error: 'No such contact' }, { status: 404 });
        const l = classify({ email: k.email, phone: k.phone, context: k.evidence ?? '', url: k.evidence_url ?? undefined, position: k.position }); // back to what the evidence says
        await q(`UPDATE voyage_contacts SET purpose=$2, region=$3, confirmed=false WHERE id=$1`, [b.id, l.purpose, l.region]); }
      else return NextResponse.json({ error: 'Unknown choice' }, { status: 400 }); return NextResponse.json({ ok: true }); }
    if (b.action === 'company_phone') { const ph = b.phone?.trim() ? cleanPhone(b.phone) : null; if (b.phone?.trim() && !ph) return NextResponse.json({ error: BAD_PHONE }, { status: 400 });
      await q(`UPDATE voyage_companies SET phone=$2, phone_source=$3 WHERE id=$1`, [b.companyId, ph?.num ?? null, ph ? 'added by Warren' : null]); return NextResponse.json({ ok: true }); }
    if (b.action === 'edit') { const [c] = await q<any>(`SELECT * FROM voyage_contacts WHERE id=$1`, [b.id]); if (!c) return NextResponse.json({ error: 'No such contact' }, { status: 404 });
      const ph = 'phone' in b ? (b.phone?.trim() ? cleanPhone(b.phone) : null) : undefined; if (ph === null && b.phone?.trim()) return NextResponse.json({ error: BAD_PHONE }, { status: 400 });
      if (ph !== undefined) await q(`UPDATE voyage_contacts SET phone=$2, phone_source=$3, phone_bad=false WHERE id=$1`, [b.id, ph?.num ?? null, ph ? 'edited by Warren' : null]); if ('phone_bad' in b) await q(`UPDATE voyage_contacts SET phone_bad=$2 WHERE id=$1`, [b.id, !!b.phone_bad]);
      const email = 'email' in b ? (b.email?.trim() || null) : c.email; const st = 'email_status' in b && ST.includes(b.email_status) ? b.email_status : c.email_status;
      await q(`UPDATE voyage_contacts SET name=$2, position=$3, email=$4, email_status=$5, linkedin_url=$6, notes=$7, email_source=CASE WHEN $4 IS DISTINCT FROM email OR $5 IS DISTINCT FROM email_status THEN 'edited by Warren' ELSE email_source END WHERE id=$1`, [b.id, 'name' in b ? b.name : c.name, 'position' in b ? b.position : c.position, email, email ? st : 'none', 'linkedin_url' in b ? b.linkedin_url : c.linkedin_url, 'notes' in b ? b.notes : c.notes]); return NextResponse.json({ ok: true }); }
    if (b.action === 'delete') { await q(`DELETE FROM voyage_contacts WHERE id=$1`, [b.id]); return NextResponse.json({ ok: true }); }
    // A guessed address is only ever a suggestion and is stored as such.
    if (b.action === 'guess') { const [c] = await q<any>(`SELECT website FROM voyage_companies WHERE id=$1`, [b.companyId]); const d = c?.website?.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]; if (!d || !b.name) return NextResponse.json({ error: 'Needs the company website and the person\'s name.' }, { status: 400 });
      const [f, ...rest] = String(b.name).toLowerCase().replace(/[^a-z ]/g, '').split(/\s+/); const l = rest.pop() ?? ''; const email = `${f}${l ? '.' + l : ''}@${d}`;
      await q(`INSERT INTO voyage_contacts(company_id,name,position,email,email_status,email_source,source,notes) VALUES ($1,$2,$3,$4,'guessed','pattern guess, NOT verified','pattern guess','Guessed address. Verify it before using it.') ON CONFLICT DO NOTHING`, [b.companyId, b.name, b.position || null, email]); return NextResponse.json({ ok: true, email }); }
    const map: Record<string, () => Promise<any>> = { hunter_search: () => hunterSearch(b.companyId), hunter_verify: () => hunterVerify(b.contactId), hunter_balance: () => hunterBalance(), website: () => websiteContacts(b.companyId) };
    if (map[b.action]) { const r = await map[b.action](); return NextResponse.json({ ...r, usage: await usage() }, { status: r.ok === false ? 422 : 200 }); }
  } catch (e: any) { return NextResponse.json({ error: String(e.message).slice(0, 300) }, { status: 500 }); }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
