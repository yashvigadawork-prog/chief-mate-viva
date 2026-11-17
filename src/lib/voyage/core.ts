import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { q } from '../db';

// ---------- VOYAGE password gate (second lock, on top of the app login) ----------
export const VC = 'voyage_auth';
const hashPw = (pw: string, salt: string) => scryptSync(pw, salt, 64).toString('hex');
const sign = (exp: number, pwHash: string) => createHmac('sha256', `${process.env.AUTH_SECRET}:voyage:${pwHash}`).update(String(exp)).digest('hex');
export async function pwState() { const [a] = await q<any>(`SELECT pw_hash, locked_until FROM voyage_auth WHERE id=1`); return { isSet: !!a?.pw_hash, locked: a?.locked_until && new Date(a.locked_until) > new Date() }; }
export async function setPassword(pw: string) { const salt = randomBytes(16).toString('hex'); await q(`UPDATE voyage_auth SET pw_hash=$1, salt=$2, set_at=now(), failed=0, locked_until=NULL WHERE id=1`, [hashPw(pw, salt), salt]); }
export async function checkPassword(pw: string): Promise<'ok' | 'bad' | 'locked' | 'unset'> {
  const [a] = await q<any>(`SELECT * FROM voyage_auth WHERE id=1`); if (!a.pw_hash) return 'unset';
  if (a.locked_until && new Date(a.locked_until) > new Date()) return 'locked';
  const ok = timingSafeEqual(Buffer.from(hashPw(pw, a.salt)), Buffer.from(a.pw_hash));
  if (ok) { await q(`UPDATE voyage_auth SET failed=0 WHERE id=1`); return 'ok'; }
  await q(`UPDATE voyage_auth SET locked_until=CASE WHEN failed+1>=5 THEN now()+interval '15 minutes' ELSE locked_until END, failed=CASE WHEN failed+1>=5 THEN 0 ELSE failed+1 END WHERE id=1`); return 'bad';
}
export async function makeCookie() { const [a] = await q<any>(`SELECT pw_hash FROM voyage_auth WHERE id=1`); const exp = Date.now() + 12 * 3600_000; return { value: `${exp}.${sign(exp, a.pw_hash)}`, exp }; }
export async function voyageOk() {
  const v = (await cookies()).get(VC)?.value; if (!v) return false; const [e, s] = v.split('.'); const exp = Number(e); if (!(exp > Date.now())) return false;
  const [a] = await q<any>(`SELECT pw_hash FROM voyage_auth WHERE id=1`); if (!a?.pw_hash) return false;
  const good = sign(exp, a.pw_hash); return s?.length === good.length && timingSafeEqual(Buffer.from(s), Buffer.from(good));
}
// API guard: the app login is already enforced by proxy.ts; this adds the VOYAGE password check.
export async function gate(): Promise<NextResponse | null> { return (await voyageOk()) ? null : NextResponse.json({ error: 'VOYAGE is locked. Enter the VOYAGE password.' }, { status: 401 }); }

// ---------- encryption for Gmail tokens (key derived from the server secret; never sent to the browser) ----------
const key = () => createHash('sha256').update(`${process.env.AUTH_SECRET}:voyage-enc`).digest();
export const enc = (t: string) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv); const b = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), b].map(x => x.toString('base64')).join('.'); };
export const dec = (s: string) => { const [iv, tag, b] = s.split('.').map(x => Buffer.from(x, 'base64')); const d = createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(b), d.final()]).toString('utf8'); };

// ---------- shared helpers ----------
export const companyKey = (n: string) => n.toLowerCase().replace(/&/g, 'and').replace(/\b(ltd|limited|group|pvt|private|llc|gmbh|shipmanagement|ship management|maritime|marine|services|co)\b/g, '').replace(/[^a-z0-9]+/g, '');
export const STATUSES = ['New', 'Contacted', 'Follow-up 1', 'Follow-up 2', 'Quarterly re-touch', 'Replied', 'Interview', 'Placed', 'Declined'] as const;

// Captain's Log: only ever written next to a real event.
export const logEvent = (kind: string, text: string, companyId: number | null = null, ref: string | null = null) =>
  q(`INSERT INTO voyage_log(kind,text,company_id,ref) VALUES ($1,$2,$3,$4)`, [kind, text, companyId, ref]);

const MILES: [string, string, string][] = [
  ['first_contact', 'First contact made', `SELECT count(*)::int n FROM voyage_messages WHERE direction='out' AND status='sent' AND channel IN ('email','linkedin','phone','whatsapp') AND outcome IS DISTINCT FROM 'wrong_number'`],
  ['ports_10', '10 ports visited', `SELECT count(*)::int n FROM voyage_companies WHERE status<>'New'`],
  ['contacted_25', '25 companies contacted', `SELECT count(*)::int n FROM voyage_companies WHERE status<>'New'`],
  ['first_reply', 'First reply landed', `SELECT count(*)::int n FROM voyage_status_history WHERE new_status='Replied' UNION ALL SELECT count(*)::int FROM voyage_messages WHERE direction='in'`],
  ['first_interview', 'First interview secured', `SELECT count(*)::int n FROM voyage_status_history WHERE new_status='Interview'`],
  ['first_placement', 'First placement achieved', `SELECT count(*)::int n FROM voyage_status_history WHERE new_status='Placed'`],
];
const NEED: Record<string, number> = { first_contact: 1, ports_10: 10, contacted_25: 25, first_reply: 1, first_interview: 1, first_placement: 1 };
export async function checkMilestones(ref: string | null = null) {
  const won: string[] = [];
  for (const [k, label, sql] of MILES) {
    const rows = await q<{ n: number }>(sql); const n = rows.reduce((a, r) => a + r.n, 0);
    if (n >= NEED[k] && (await q(`INSERT INTO voyage_milestones(key,trigger_ref) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING key`, [k, ref ?? `${n} matching records`])).length) { won.push(label); await logEvent('milestone', `Badge unlocked: ${label}.`, null, k); }
  }
  return won;
}
export async function setStatus(id: number, status: string, source: 'auto' | 'manual', notes: string | null = null) {
  const [c] = await q<any>(`SELECT name, status FROM voyage_companies WHERE id=$1`, [id]); if (!c || c.status === status) return false;
  await q(`UPDATE voyage_companies SET status=$2, status_at=now() WHERE id=$1`, [id, status]);
  await q(`INSERT INTO voyage_status_history(company_id,old_status,new_status,source,notes) VALUES ($1,$2,$3,$4,$5)`, [id, c.status, status, source, notes]);
  const t: Record<string, string> = { Contacted: `Set sail toward ${c.name}.`, 'Follow-up 1': `First follow-up dispatched to ${c.name}.`, 'Follow-up 2': `Second follow-up dispatched to ${c.name}.`, 'Quarterly re-touch': `${c.name} moved to the quarterly re-touch bucket.`, Replied: `A reply washed ashore from ${c.name}.`, Interview: `Interview secured with ${c.name}.`, Placed: `Placed. Land ahead with ${c.name}.`, Declined: `${c.name} declined.`, New: `${c.name} moved back to New.` };
  await logEvent('status', `${t[status]} (${source === 'manual' ? 'set by Warren' : 'automatic'})`, id, `${c.status}->${status}`); await checkMilestones(`${c.name}: ${c.status} -> ${status}`); return true;
}
