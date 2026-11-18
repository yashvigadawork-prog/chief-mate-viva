// Reads emails and phone numbers out of a web page's HTML, with the words around each one. No imports except the phone helper: the tests run it on sample HTML.
import { cleanPhone } from './phone.ts';

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', commat: '@', period: '.' };
const decode = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d))).replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);

export function htmlToText(html: string): string {
  let h = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ');
  // A mailto: or tel: link is the page's own statement of the address, so keep it in the text even when the link text is "Email us".
  h = h.replace(/<a\b[^>]*href=["']mailto:([^"'?]+)[^>]*>([\s\S]*?)<\/a>/gi, (_, e, t) => ` ${t} ${decode(e)} `).replace(/<a\b[^>]*href=["']tel:([^"']+)[^>]*>([\s\S]*?)<\/a>/gi, (_, n, t) => ` ${t} ${decode(n)} `);
  h = h.replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d|\/td|\/section|\/address)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ');
  return decode(h).split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

export type Hit = { kind: 'email' | 'phone'; value: string; window: string; at: number };
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g; const PHONE = /\+\d[\d\s().-]{7,17}\d/g; const WIN = 170;
const JUNK = /\.(png|jpe?g|gif|svg|webp|css|js)$|^(example|test|your|name|email|user|sentry)@|@(example|domain|email|sentry|wixpress)\./i;
const win = (t: string, i: number, n: number) => t.slice(Math.max(0, i - WIN), i + n + WIN).replace(/\s+/g, ' ').trim();

export function findHits(text: string): Hit[] {
  const out: Hit[] = [];
  for (const m of text.matchAll(EMAIL)) { const v = m[0].replace(/[.,;:]+$/, ''); if (!JUNK.test(v)) out.push({ kind: 'email', value: v.toLowerCase(), window: win(text, m.index!, v.length), at: m.index! }); }
  for (const m of text.matchAll(PHONE)) { const p = cleanPhone(m[0]); if (p?.intl) out.push({ kind: 'phone', value: p.num, window: win(text, m.index!, m[0].length), at: m.index! }); }
  return out.sort((a, b) => a.at - b.at);
}

// An email and a phone number written next to each other are one contact. Returns rows of { email?, phone?, window }.
export function pair(hits: Hit[], gap = 200) {
  const rows: { email?: string; phone?: string; window: string }[] = []; const used = new Set<Hit>();
  for (const e of hits.filter(h => h.kind === 'email')) {
    const p = hits.filter(h => h.kind === 'phone' && !used.has(h) && Math.abs(h.at - e.at) <= gap).sort((a, b) => Math.abs(a.at - e.at) - Math.abs(b.at - e.at))[0];
    if (p) used.add(p); rows.push({ email: e.value, phone: p?.value, window: e.window });
  }
  for (const p of hits.filter(h => h.kind === 'phone' && !used.has(h))) rows.push({ phone: p.value, window: p.window });
  return rows;
}
