// Phone helpers. No imports on purpose: used by the browser (links, form) and the server (validation, web search).
export type Phone = { num: string; intl: boolean };

// "+91 98765-43210" -> "+919876543210". Needs 8 to 15 digits. A number without a country code is kept but flagged (intl: false).
export function cleanPhone(raw?: string | null): Phone | null {
  let s = (raw ?? '').trim().replace(/[\s().-]/g, ''); if (!s) return null;
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (!/^\+?\d+$/.test(s)) return null;
  const digits = s.replace(/\D/g, ''); if (digits.length < 8 || digits.length > 15) return null;
  return { num: s.startsWith('+') ? '+' + digits : digits, intl: s.startsWith('+') };
}
export const telHref = (p: Phone) => `tel:${p.num}`;
// WhatsApp only works with a country code. Returns null otherwise.
export const waHref = (p: Phone, text?: string) => (p.intl ? `https://wa.me/${p.num.slice(1)}${text ? `?text=${encodeURIComponent(text)}` : ''}` : null);

// Only numbers written with a "+" country code are picked out of free text, so dates, prices and ids are not mistaken for phones.
export function findPhones(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.match(/\+\d[\d\s().-]{7,17}\d/g) ?? []) { const p = cleanPhone(m); if (p) out.add(p.num); }
  return [...out];
}
