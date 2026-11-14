import { randomBytes } from 'node:crypto';
import { q } from '../db';
import { dec, enc, logEvent, setStatus } from './core';

export const SCOPES = ['https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/userinfo.email'];
export const oauthConfigured = () => !!(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET);
export const authUrl = (redirect: string, state: string) => `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!, redirect_uri: redirect, response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state })}`;
const TOKEN_URL = process.env.GOOGLE_TOKEN_URL ?? 'https://oauth2.googleapis.com/token'; const GMAIL = process.env.GMAIL_API_BASE ?? 'https://gmail.googleapis.com';
const tok = async (body: Record<string, string>) => { const r = await fetch(TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!, client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!, ...body }) }); return { ok: r.ok, j: await r.json() as any }; };

export async function connect(code: string, redirect: string) {
  const t = await tok({ code, redirect_uri: redirect, grant_type: 'authorization_code' }); if (!t.ok || !t.j.refresh_token) return { ok: false as const, error: t.j.error_description ?? 'Google did not return a long-lived sign-in. Remove the app under your Google account permissions and connect again.' };
  const g = (p: string) => fetch(`${GMAIL}/gmail/v1/users/me/${p}`, { headers: { authorization: `Bearer ${t.j.access_token}` } }).then(r => r.json() as any);
  const prof = await g('profile'); if (!prof.emailAddress) return { ok: false as const, error: 'Could not read the Gmail profile (is the Gmail API enabled for your Google Cloud project?).' };
  await q(`INSERT INTO voyage_gmail(id,email,refresh_enc,scopes,history_id,connected_at,last_error) VALUES (1,$1,$2,$3,$4,now(),NULL) ON CONFLICT (id) DO UPDATE SET email=$1, refresh_enc=$2, scopes=$3, history_id=$4, connected_at=now(), last_error=NULL`, [prof.emailAddress, enc(t.j.refresh_token), t.j.scope ?? SCOPES.join(' '), String(prof.historyId)]);
  await logEvent('gmail', `Gmail connected (${prof.emailAddress}).`); return { ok: true as const, email: prof.emailAddress as string };
}
export const status = async () => { const [g] = await q<any>(`SELECT email, connected_at, last_sync, last_error, scopes FROM voyage_gmail WHERE id=1`); return { configured: oauthConfigured(), connected: !!g?.email, email: g?.email ?? null, connectedAt: g?.connected_at, lastSync: g?.last_sync, lastError: g?.last_error ?? null }; };
export async function disconnect() { const [g] = await q<any>(`SELECT refresh_enc FROM voyage_gmail WHERE id=1`); if (g?.refresh_enc) { try { await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(dec(g.refresh_enc))}`, { method: 'POST' }); } catch {} } await q(`DELETE FROM voyage_gmail WHERE id=1`); await logEvent('gmail', 'Gmail disconnected.'); }
async function access(): Promise<string> {
  const [g] = await q<any>(`SELECT refresh_enc FROM voyage_gmail WHERE id=1`); if (!g?.refresh_enc) throw new Error('Gmail is not connected.');
  const t = await tok({ refresh_token: dec(g.refresh_enc), grant_type: 'refresh_token' });
  if (!t.ok) { const m = t.j.error === 'invalid_grant' ? 'Google ended the Gmail sign-in (this happens every 7 days while the Google app is in Testing mode, or after a password change). Reconnect Gmail.' : (t.j.error_description ?? 'Gmail token refresh failed'); await q(`UPDATE voyage_gmail SET last_error=$1 WHERE id=1`, [m]); throw new Error(m); }
  return t.j.access_token;
}
const api = async (path: string, init?: RequestInit) => { const a = await access(); const r = await fetch(`${GMAIL}/gmail/v1/users/me/${path}`, { ...init, headers: { authorization: `Bearer ${a}`, 'content-type': 'application/json', ...(init?.headers ?? {}) } }); return { status: r.status, j: await r.json().catch(() => ({})) as any }; };
import { b64u, buildMime } from './mime';
export async function send(o: { to: string; subject: string; body: string; cv: { filename: string; mime: string; data: Buffer }; threadId?: string | null; inReplyTo?: string | null }) {
  const raw = b64u(Buffer.from(buildMime(o))); const r = await api('messages/send', { method: 'POST', body: JSON.stringify({ raw, ...(o.threadId ? { threadId: o.threadId } : {}) }) });
  if (r.status >= 300) throw new Error(r.j?.error?.message ?? `Gmail returned ${r.status}`); return { id: r.j.id as string, threadId: r.j.threadId as string };
}

const AUTO = /out of office|automatic reply|auto.?reply|undeliverable|delivery status|mail delivery|failure notice/i;
// Looks for new replies. Uses Gmail's change history so the whole inbox is never rescanned; falls back to the known threads if history has expired.
export async function syncReplies() {
  const [g] = await q<any>(`SELECT * FROM voyage_gmail WHERE id=1`); if (!g?.email) return { ok: false as const, error: 'Gmail is not connected.' };
  try {
    const me = String(g.email).toLowerCase(); const ids = new Set<string>(); let newHist = g.history_id as string; let fallback = false;
    if (g.history_id) { let page = ''; do { const r = await api(`history?startHistoryId=${g.history_id}&historyTypes=messageAdded&maxResults=100${page ? `&pageToken=${page}` : ''}`);
      if (r.status === 404) { fallback = true; break; } if (r.status >= 300) throw new Error(r.j?.error?.message ?? `Gmail returned ${r.status}`);
      for (const h of r.j.history ?? []) for (const m of h.messagesAdded ?? []) ids.add(m.message.id); newHist = r.j.historyId ?? newHist; page = r.j.nextPageToken ?? ''; } while (page); } else fallback = true;
    if (fallback) { const th = await q<any>(`SELECT DISTINCT gmail_thread_id t FROM voyage_messages WHERE direction='out' AND status='sent' AND gmail_thread_id IS NOT NULL AND sent_at > now()-interval '150 days'`);
      for (const t of th.slice(0, 150)) { const r = await api(`threads/${t.t}?format=minimal`); for (const m of r.j.messages ?? []) ids.add(m.id); } const p = await api('profile'); newHist = String(p.j.historyId ?? newHist); }
    let replies = 0, review = 0;
    for (const id of ids) {
      if ((await q(`SELECT 1 FROM voyage_messages WHERE gmail_message_id=$1`, [id])).length) continue;
      const r = await api(`messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=Auto-Submitted&metadataHeaders=Precedence`); if (r.status >= 300) continue; const m = r.j;
      if ((m.labelIds ?? []).includes('SENT') || (m.labelIds ?? []).includes('DRAFT')) continue;
      const h = (n: string) => (m.payload?.headers ?? []).find((x: any) => x.name.toLowerCase() === n.toLowerCase())?.value as string | undefined;
      const from = (h('From')?.match(/<([^>]+)>/)?.[1] ?? h('From') ?? '').toLowerCase().trim(); if (!from || from === me) continue;
      const sentTime = m.internalDate ? new Date(Number(m.internalDate)) : new Date(); const subj = h('Subject') ?? '';
      const [thread] = await q<any>(`SELECT company_id, contact_id FROM voyage_messages WHERE gmail_thread_id=$1 AND direction='out' ORDER BY id LIMIT 1`, [m.threadId]);
      const [byContact] = thread ? [null] : await q<any>(`SELECT id, company_id FROM voyage_contacts WHERE lower(email)=$1 LIMIT 1`, [from]);
      if (!thread && !byContact) continue;                                     // unrelated mail: ignored, never attached to a company
      const auto = AUTO.test(subj) || /auto-/i.test(h('Auto-Submitted') ?? '') && !/^no$/i.test(h('Auto-Submitted') ?? '') || /bulk|junk/i.test(h('Precedence') ?? '');
      const confident = !!thread && !auto; const company = thread?.company_id ?? byContact.company_id;
      await q(`INSERT INTO voyage_messages(company_id,contact_id,channel,direction,type,to_email,subject,final_body,status,sent_at,gmail_message_id,gmail_thread_id) VALUES ($1,$2,'email','in','reply',$3,$4,$5,$6,$7,$8,$9)`, [company, thread?.contact_id ?? byContact?.id ?? null, from, subj, m.snippet ?? '', confident ? 'received' : 'needs_review', sentTime, id, m.threadId]);
      if (confident) { replies++; const [c] = await q<any>(`SELECT status FROM voyage_companies WHERE id=$1`, [company]); if (!['Interview', 'Placed', 'Declined'].includes(c.status)) await setStatus(company, 'Replied', 'auto', `Gmail reply from ${from}`); } else review++;
    }
    await q(`UPDATE voyage_gmail SET history_id=$1, last_sync=now(), last_error=NULL WHERE id=1`, [newHist]); return { ok: true as const, replies, needsReview: review, fallback };
  } catch (e: any) { await q(`UPDATE voyage_gmail SET last_error=$1 WHERE id=1`, [String(e.message).slice(0, 300)]); return { ok: false as const, error: String(e.message) }; }
}
