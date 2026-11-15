'use client';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, Loader2, Paperclip, Send } from 'lucide-react';
import { vget, vpost } from './api';

// Draft -> Warren edits every word -> Warren checks recipient and attachment -> Warren presses Send. Nothing is ever sent by itself.
export function EmailComposer({ company, contacts, type, contactId: c0, onDone }: { company: { id: number; name: string }; contacts: any[]; type: 'initial' | 'followup1' | 'followup2' | 'retouch'; contactId?: number | null; onDone: () => void }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(true); const [contactId, setContactId] = useState<number | null>(c0 ?? contacts.find(c => c.email)?.id ?? null);
  const [to, setTo] = useState(''); const [subject, setSubject] = useState(''); const [body, setBody] = useState(''); const [confirm, setConfirm] = useState(false); const [msgs, setMsgs] = useState<string[]>([]); const [probs, setProbs] = useState<string[]>([]); const [cv, setCv] = useState<any>(null); const [gm, setGm] = useState<any>(null); const [sent, setSent] = useState<number | null>(null);
  async function draft(cid: number | null) { setBusy(true); setErr(''); setMsgs([]); const r = await vpost('outreach', { action: 'draft_email', companyId: company.id, contactId: cid, type }); if (!r.ok) { setErr(r.j.error ?? 'Could not draft'); setD(null); } else { setD(r.j); setTo(r.j.toEmail ?? ''); setSubject(r.j.subject); setBody(r.j.body); setProbs(r.j.problems); } setBusy(false); }
  useEffect(() => { draft(contactId); vget('home?sync=0').then(r => { setCv(r.j.cv); setGm(r.j.gmail); }); }, []); // eslint-disable-line
  useEffect(() => { if (!d) return; const t = setTimeout(async () => { const r = await vpost('outreach', { action: 'check', subject, body, company: company.name }); setProbs(r.j.problems ?? []); await vpost('outreach', { action: 'save_draft', id: d.messageId, subject, body, toEmail: to, contactId }); }, 700); return () => clearTimeout(t); }, [subject, body, to]); // eslint-disable-line
  async function send() { setBusy(true); setMsgs([]); const r = await vpost('outreach', { action: 'send_email', id: d.messageId, subject, body, toEmail: to, confirm: true }); setBusy(false); setConfirm(false); if (r.ok) { setSent(r.j.sentInLast24h); onDone(); } else setMsgs(r.j.missing ?? [r.j.error]); }
  if (sent != null) return <p className="relative overflow-hidden rounded-2xl bg-[#d8f7ee] p-4 text-sm font-semibold text-[#0a7f6c]"><motion.span aria-hidden className="absolute top-3 text-[#0a7f6c]" initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: 420, y: -30, opacity: 0 }} transition={{ duration: 1.1, ease: 'easeIn' }}><Send className="size-5" /></motion.span>Sent from your Gmail. You have sent {sent} application email{sent === 1 ? '' : 's'} in the last 24 hours.</p>;
  if (busy && !d) return <p className="flex items-center gap-2 text-sm text-[#4c7a94]"><Loader2 className="size-4 animate-spin" />Drafting a personalised email…</p>;
  if (!d) return <div className="space-y-2"><p className="rounded-2xl bg-[#ffe6df] p-3 text-sm text-[#c1452b]">{err}</p></div>;
  const sel = contacts.find(c => c.id === contactId); const guessed = sel?.email_status === 'guessed' && sel.email?.toLowerCase() === to.toLowerCase();
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-bold">To contact<select value={contactId ?? ''} onChange={e => { const id = e.target.value ? +e.target.value : null; setContactId(id); const c = contacts.find(x => x.id === id); if (c?.email) setTo(c.email); }}><option value="">(no named contact)</option>{contacts.map(c => <option key={c.id} value={c.id}>{c.name ?? 'Unnamed'}{c.position ? `, ${c.position}` : ''} · {c.email ?? 'no email'}</option>)}</select></label>
        <label className="text-sm font-bold">Recipient email<input value={to} onChange={e => setTo(e.target.value)} placeholder="name@company.com" />{sel?.email && sel.email.toLowerCase() === to.toLowerCase() && <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs ${sel.email_status === 'verified' ? 'bg-[#d8f7ee] text-[#0a7f6c]' : 'bg-[#fff0cc] text-[#8a6100]'}`}>{sel.email_status === 'verified' ? 'verified' : sel.email_status === 'reported' ? 'reported by a source, not verified' : sel.email_status === 'guessed' ? 'GUESSED, not verified' : 'unverified'}</span>}</label></div>
      <label className="block text-sm font-bold">Subject<input value={subject} onChange={e => setSubject(e.target.value)} /></label>
      <label className="block text-sm font-bold">Message (edit anything, including greeting and signature)<textarea value={body} onChange={e => setBody(e.target.value)} rows={14} /></label>
      {d.factUsed && <p className="text-xs text-[#4c7a94]">Facts about you used in this draft: {d.factUsed}</p>}
      {probs.length > 0 && <ul className="rounded-2xl bg-[#fff6e6] p-3 text-sm text-[#8a6100]">{probs.map(p => <li key={p}>• {p}</li>)}</ul>}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#eef7fb] p-3 text-sm"><Paperclip className="size-4" />{cv ? <span>Attached: <b>{cv.filename}</b> (the same CV on every email)</span> : <b className="text-[#c1452b]">No CV uploaded. Upload it in Setup first.</b>}<span className="ml-auto">{gm?.connected ? `From ${gm.email}` : <b className="text-[#c1452b]">Gmail not connected</b>}</span></div>
      {msgs.length > 0 && <ul role="alert" className="rounded-2xl bg-[#ffe6df] p-3 text-sm text-[#c1452b]">{msgs.map(m => <li key={m}>• {m}</li>)}</ul>}
      <div className="flex flex-wrap gap-2"><button className="v-btn coral" disabled={busy || !to || !cv || !gm?.connected || guessed} onClick={() => setConfirm(true)}><Send className="size-4" />Send</button>
        <button className="v-btn ghost" onClick={async () => { await vpost('outreach', { action: 'discard_draft', id: d.messageId }); onDone(); }}>Discard draft</button>{guessed && <span className="self-center text-xs font-bold text-[#c1452b]">Confirm the address first.</span>}</div>
      {confirm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onKeyDown={e => e.key === 'Escape' && setConfirm(false)}>
        <motion.div role="dialog" aria-modal="true" aria-labelledby="sendq" initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="v-card w-full max-w-md space-y-3 bg-white p-6">
          <h3 id="sendq" className="text-2xl">Send this email now?</h3><p className="text-sm text-[#4c7a94]">It goes out from your Gmail straight away and cannot be unsent.</p>
          <dl className="space-y-1 rounded-2xl bg-[#eef7fb] p-3 text-sm"><div><dt className="inline font-bold">To: </dt><dd className="inline break-all">{to}</dd></div><div><dt className="inline font-bold">Subject: </dt><dd className="inline">{subject}</dd></div><div><dt className="inline font-bold">Attached: </dt><dd className="inline">{cv?.filename}</dd></div><div><dt className="inline font-bold">From: </dt><dd className="inline">{gm?.email}</dd></div></dl>
          <p className="line-clamp-3 whitespace-pre-wrap text-xs text-[#4c7a94]">{body}</p>
          <div className="flex flex-wrap justify-end gap-2"><button autoFocus className="v-btn ghost" onClick={() => setConfirm(false)}>Cancel, go back</button><button className="v-btn coral" disabled={busy} onClick={send}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Yes, send</button></div></motion.div></div>}
    </div>
  );
}

export function LinkedInHelper({ company, contacts, type, onDone }: { company: { id: number; name: string }; contacts: any[]; type?: string; onDone: () => void }) {
  const [d, setD] = useState<any>(null); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [cid, setCid] = useState<number | null>(contacts[0]?.id ?? null);
  async function go() { setBusy(true); setErr(''); const r = await vpost('outreach', { action: 'draft_linkedin', companyId: company.id, contactId: cid, type: type ?? 'initial' }); if (r.ok) { setD(r.j); setText(r.j.message); } else setErr(r.j.error); setBusy(false); }
  return (
    <div className="space-y-3"><p className="text-sm text-[#4c7a94]">LinkedIn is done by you, in your own account. VOYAGE only drafts the words and gives you the search link. It never logs in, scrapes or sends.</p>
      <div className="flex flex-wrap gap-2"><select className="max-w-xs" value={cid ?? ''} onChange={e => setCid(e.target.value ? +e.target.value : null)}><option value="">(no named person yet)</option>{contacts.map(c => <option key={c.id} value={c.id}>{c.name ?? 'Unnamed'}{c.position ? `, ${c.position}` : ''}</option>)}</select><button className="v-btn" onClick={go} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Draft a short message</button></div>
      {err && <p className="rounded-2xl bg-[#ffe6df] p-3 text-sm text-[#c1452b]">{err}</p>}
      {d && <><a href={d.searchUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-bold underline"><ExternalLink className="size-4" />Open the LinkedIn search for this company</a><p className="text-xs text-[#4c7a94]">Roles to look for: {d.titles.join(' · ')}</p>
        <textarea rows={4} value={text} onChange={e => setText(e.target.value)} /><p className="text-xs text-[#4c7a94]">{text.length} characters. Edit it, send it yourself on LinkedIn, then record it here.</p>
        <button className="v-btn coral" onClick={async () => { await vpost('outreach', { action: 'mark_linkedin_sent', id: d.messageId, finalText: text }); onDone(); setD(null); }}>I sent this on LinkedIn</button></>}</div>
  );
}
