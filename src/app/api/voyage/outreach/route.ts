import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { checkMilestones, gate, logEvent, setStatus } from '@/lib/voyage/core';
import { companyLineFor, draftEmail, draftLinkedIn, problems } from '@/lib/voyage/draft';
import { PLACEHOLDER } from '@/lib/voyage/checks';
import * as gmail from '@/lib/voyage/gmail';

export const maxDuration = 120;
const NEXT: Record<string, string> = { initial: 'Contacted', followup1: 'Follow-up 1', followup2: 'Follow-up 2', retouch: 'Quarterly re-touch' };
const FINAL = ['Replied', 'Interview', 'Placed', 'Declined'];
const dataOf = (v: any) => Buffer.from(typeof v === 'string' ? v.replace(/^\\x/, '') : v, 'hex');

export async function POST(req: Request) {
  const g = await gate(); if (g) return g; const b = await req.json();
  try {
    if (b.action === 'draft_email') { const r = await draftEmail(b.companyId, b.contactId ?? null, b.type ?? 'initial'); if (!r.ok) return NextResponse.json(r, { status: 422 });
      const [m] = await q<any>(`INSERT INTO voyage_messages(company_id,contact_id,channel,type,to_email,subject,draft,final_body,status) VALUES ($1,$2,'email',$3,$4,$5,$6,$6,'draft') RETURNING id`, [b.companyId, b.contactId ?? null, b.type ?? 'initial', r.toEmail, r.subject, r.body]); return NextResponse.json({ ...r, messageId: m.id }); }
    if (b.action === 'company_line') return NextResponse.json({ ok: true, ...(await companyLineFor(b.companyId, b.avoid)) });
    if (b.action === 'draft_linkedin') { const r = await draftLinkedIn(b.companyId, b.contactId ?? null); if (!r.ok) return NextResponse.json(r, { status: 422 });
      const [m] = await q<any>(`INSERT INTO voyage_messages(company_id,contact_id,channel,type,draft,final_body,status) VALUES ($1,$2,'linkedin',$3,$4,$4,'draft') RETURNING id`, [b.companyId, b.contactId ?? null, b.type ?? 'initial', r.message]); return NextResponse.json({ ...r, messageId: m.id }); }
    if (b.action === 'save_draft') { await q(`UPDATE voyage_messages SET subject=$2, final_body=$3, to_email=$4, contact_id=$5 WHERE id=$1 AND status='draft'`, [b.id, b.subject ?? null, b.body, b.toEmail ?? null, b.contactId ?? null]); return NextResponse.json({ ok: true }); }
    if (b.action === 'discard_draft') { await q(`DELETE FROM voyage_messages WHERE id=$1 AND status='draft'`, [b.id]); return NextResponse.json({ ok: true }); }
    // LinkedIn is never automated: Warren sends it himself and records it here.
    if (b.action === 'mark_linkedin_sent') { const [m] = await q<any>(`SELECT * FROM voyage_messages WHERE id=$1 AND channel='linkedin'`, [b.id]); if (!m) return NextResponse.json({ error: 'No such message' }, { status: 404 });
      await q(`UPDATE voyage_messages SET status='sent', sent_at=now(), final_body=$2 WHERE id=$1`, [b.id, b.finalText ?? m.final_body]); const [c] = await q<any>(`SELECT status FROM voyage_companies WHERE id=$1`, [m.company_id]); if (c.status === 'New') await setStatus(m.company_id, 'Contacted', 'auto', 'LinkedIn message marked as sent'); await logEvent('outreach', 'A LinkedIn message was marked as sent.', m.company_id); await checkMilestones(); return NextResponse.json({ ok: true }); }
    if (b.action === 'log') { // phone, WhatsApp, interview or note, recorded by hand
      if (!['phone', 'whatsapp', 'note', 'interview'].includes(b.channel)) return NextResponse.json({ error: 'Unknown channel' }, { status: 400 });
      const phone = b.channel === 'phone'; const dir = b.direction === 'in' ? 'in' : 'out'; const outcome = !phone ? null : dir === 'in' ? 'spoke' : b.outcome;
      if (phone && !['spoke', 'no_answer', 'wrong_number'].includes(outcome)) return NextResponse.json({ error: 'Choose what happened on the call.' }, { status: 400 });
      if (b.callback && !/^\d{4}-\d{2}-\d{2}$/.test(b.callback)) return NextResponse.json({ error: 'That call-back date is not valid.' }, { status: 400 });
      await q(`INSERT INTO voyage_messages(company_id,contact_id,channel,direction,type,subject,final_body,status,sent_at,outcome) VALUES ($1,$2,$3,$4,'other',$5,$6,'sent',$7,$8)`, [b.companyId, b.contactId ?? null, b.channel, dir, b.subject || null, b.text || '', b.when || new Date().toISOString(), outcome]);
      await logEvent('outreach', `Recorded by hand: ${b.channel}${phone ? ` (${outcome!.replace('_', ' ')})` : ''}${dir === 'in' ? ' (received)' : ''}.`, b.companyId);
      if (phone) {
        if (outcome === 'wrong_number' && b.contactId) await q(`UPDATE voyage_contacts SET phone_bad=true WHERE id=$1`, [b.contactId]);
        if (outcome === 'spoke' && b.confirmRecruitment && b.contactId) await q(`UPDATE voyage_contacts SET purpose='recruitment', region='india', confirmed=true WHERE id=$1`, [b.contactId]); // Warren says this was the Indian officer recruitment desk
        await q(`UPDATE voyage_tasks SET status='done', done_at=now() WHERE company_id=$1 AND kind='call' AND status='todo' AND key IS NULL`, [b.companyId]); // this call answers the earlier call-back
        if (outcome !== 'wrong_number' && dir === 'out' && (await q<any>(`SELECT status FROM voyage_companies WHERE id=$1`, [b.companyId]))[0]?.status === 'New') await setStatus(b.companyId, 'Contacted', 'auto', 'First call made');
        if (b.callback) { const [w] = await q<any>(`SELECT COALESCE((SELECT name FROM voyage_contacts WHERE id=$2), (SELECT name FROM voyage_companies WHERE id=$1)) AS who`, [b.companyId, b.contactId ?? null]);
          await q(`INSERT INTO voyage_tasks(title,due,kind,href,company_id,status) VALUES ($1,$2,'call',$3,$4,'todo')`, [`Call back ${w?.who ?? 'them'}`, b.callback, `/voyage/companies/${b.companyId}?tab=call#outreach`, b.companyId]); } }
      if (b.status) await setStatus(b.companyId, b.status, 'manual', `Recorded ${b.channel}`); return NextResponse.json({ ok: true }); }
    if (b.action === 'send_email') {
      if (b.confirm !== true) return NextResponse.json({ error: 'Sending needs an explicit confirmation.' }, { status: 400 });
      const [m] = await q<any>(`SELECT * FROM voyage_messages WHERE id=$1 AND channel='email' AND status IN ('draft','failed')`, [b.id]); if (!m) return NextResponse.json({ error: 'This message is not a sendable draft.' }, { status: 404 });
      const to = String(b.toEmail ?? m.to_email ?? '').trim(); const subject = String(b.subject ?? m.subject ?? '').trim(); const body = String(b.body ?? m.final_body ?? '').trim();
      const missing: string[] = []; const gs = await gmail.status(); if (!gs.connected) missing.push('Gmail is not connected.'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) missing.push('There is no valid recipient email address.'); if (!subject) missing.push('The subject is empty.'); if (!body) missing.push('The message is empty.'); if (PLACEHOLDER.test(`${subject}\n${body}`)) missing.push('The message still has a {placeholder} in curly brackets. Replace or delete it.');
      const [cv] = await q<any>(`SELECT * FROM voyage_cv WHERE is_current ORDER BY id DESC LIMIT 1`); if (!cv) missing.push('No CV is uploaded. An application cannot be sent without the CV attached.');
      const [ct] = m.contact_id ? await q<any>(`SELECT email, email_status FROM voyage_contacts WHERE id=$1`, [m.contact_id]) : [null];
      if (ct && ct.email?.toLowerCase() === to.toLowerCase() && ct.email_status === 'guessed') missing.push('This address is only a guess. Confirm it (mark it verified or reported) before sending.');
      if (missing.length) return NextResponse.json({ error: 'Cannot send yet.', missing }, { status: 422 });
      const [co] = await q<any>(`SELECT name, status FROM voyage_companies WHERE id=$1`, [m.company_id]);
      const [orig] = m.type !== 'initial' ? await q<any>(`SELECT gmail_thread_id, gmail_message_id FROM voyage_messages WHERE company_id=$1 AND channel='email' AND type='initial' AND status='sent' AND gmail_thread_id IS NOT NULL ORDER BY sent_at LIMIT 1`, [m.company_id]) : [null];
      try {
        const r = await gmail.send({ to, subject, body, cv: { filename: cv.filename, mime: cv.mime, data: dataOf(cv.data) }, threadId: orig?.gmail_thread_id ?? null, inReplyTo: null });
        await q(`UPDATE voyage_messages SET status='sent', sent_at=now(), to_email=$2, subject=$3, final_body=$4, gmail_message_id=$5, gmail_thread_id=$6, cv_id=$7, cv_sha256=$8, error=NULL WHERE id=$1`, [m.id, to, subject, body, r.id, r.threadId, cv.id, cv.sha256]);
        if (!FINAL.includes(co.status)) await setStatus(m.company_id, NEXT[m.type] ?? co.status, 'auto', `Email sent to ${to}`); await logEvent('outreach', `${m.type === 'initial' ? 'Set sail toward' : 'Follow-up dispatched to'} ${co.name} (email sent).`, m.company_id, r.id);
        const [{ n }] = await q<any>(`SELECT count(*)::int n FROM voyage_messages WHERE channel='email' AND direction='out' AND status='sent' AND sent_at > now() - interval '24 hours'`); return NextResponse.json({ ok: true, sentInLast24h: n, gmailMessageId: r.id });
      } catch (e: any) { await q(`UPDATE voyage_messages SET status='failed', error=$2 WHERE id=$1`, [m.id, String(e.message).slice(0, 300)]); return NextResponse.json({ error: `Gmail did not send it: ${e.message}`, notSent: true }, { status: 502 }); }
    }
    if (b.action === 'check') return NextResponse.json({ problems: problems({ subject: b.subject, body: b.body ?? '' }, b.company ?? '') });
  } catch (e: any) { return NextResponse.json({ error: String(e.message).slice(0, 300) }, { status: 500 }); }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
