// Is this email or phone for recruiting Indian seafaring officers? Plain keyword rules over the words around the contact, with the reason kept.
// No imports on purpose: the server (when it reads pages) and the browser (badges, sorting) both use it. Never guesses: no evidence means "unknown".
export type Purpose = 'recruitment' | 'not_recruitment' | 'unknown';
export type Region = 'india' | 'outside' | 'unknown';
export type Label = { purpose: Purpose; region: Region; why: string };

const REC = /\b(crewing|crew\s+(?:manager|management|department|dept|desk|team|office|resourcing|selection)|manning|recruit\w*|careers?|talent|human\s+resources|hr|deck\s+officers?|marine\s+officers?|2nd\s+officer|second\s+officer|seafarers?|marine\s+personnel)\b/gi;
const NOT = /\b(sales|operations?|ops|bookings?|chartering|charterers?|commercial|accounts?|accounting|finance|invoices?|billing|marketing|press|media|procurement|purchas\w*|claims|agents?|agency|freight|cargo|customers?|logistics|insurance|newbuilding|enquiries|enquiry)\b/gi;
const GENERAL = /^(info|contact|office|admin|hello|mail|enquir\w*|general|reception|support|webmaster|service)$/i;
const INDIA = /\b(india|mumbai|bombay|navi\s+mumbai|chennai|madras|kolkata|calcutta|new\s+delhi|delhi|noida|gurgaon|gurugram|goa|kochi|cochin|visakhapatnam|vizag|pune|bangalore|bengaluru|hyderabad|ahmedabad|mangalore|thane|mmd)\b/gi;
const ELSEWHERE = /\b(singapore|hong\s+kong|london|united\s+kingdom|uk|cyprus|limassol|athens|piraeus|greece|germany|hamburg|denmark|copenhagen|norway|oslo|netherlands|rotterdam|dubai|uae|abu\s+dhabi|manila|philippines|shanghai|china|tokyo|japan|seoul|korea|ukraine|odessa|russia|croatia|rijeka|turkey|istanbul|panama|miami|usa|united\s+states|australia|sydney|vietnam|indonesia|jakarta|malaysia|kuala\s+lumpur|thailand|bangkok|sri\s+lanka|colombo|bangladesh|dhaka|pakistan|karachi|monaco|switzerland|geneva|bulgaria|varna|romania|constanta|poland|szczecin)\b/gi;

const hits = (re: RegExp, s: string) => [...s.matchAll(new RegExp(re.source, re.flags))].map(m => ({ w: m[0].toLowerCase(), i: m.index ?? 0 }));
const nearest = (list: { w: string; i: number }[], at: number) => list.reduce<{ w: string; i: number } | null>((b, x) => (!b || Math.abs(x.i - at) < Math.abs(b.i - at) ? x : b), null);

export function classify(i: { email?: string | null; phone?: string | null; context?: string; url?: string; position?: string | null }): Label {
  const ctx = (i.context ?? '').replace(/\s+/g, ' '); const local = (i.email ?? '').split('@')[0].replace(/[._-]+/g, ' ');
  const path = (() => { try { return decodeURIComponent(new URL(i.url ?? '').pathname).replace(/[-_/]+/g, ' '); } catch { return ''; } })();
  const at = i.email ? ctx.toLowerCase().indexOf(i.email.toLowerCase()) : i.phone ? ctx.replace(/[\s().-]/g, '').indexOf(i.phone) : -1; const mid = at >= 0 ? at : ctx.length / 2;

  // Purpose. The address name and job title count most, then the page address, then the nearby words.
  const sources: [string, number, string][] = [[local, 3, 'the address name'], [i.position ?? '', 3, 'the job title'], [path, 2, 'the page address'], [ctx, 1, 'the nearby words']];
  let rec = 0, not = 0, recWhy: string[] = [], notWhy: string[] = [];
  for (const [text, weight, from] of sources) { const r = hits(REC, text), n = hits(NOT, text); if (r.length) { rec += weight * Math.min(r.length, 2); recWhy.push(`“${r[0].w}” in ${from}`); } if (n.length) { not += weight * Math.min(n.length, 2); notWhy.push(`“${n[0].w}” in ${from}`); } }
  const general = !!i.email && GENERAL.test(local.trim());
  const purpose: Purpose = rec > not ? 'recruitment' : not > rec ? 'not_recruitment' : 'unknown';
  const pWhy = purpose === 'recruitment' ? `Seafarer recruitment: ${recWhy.slice(0, 2).join(', ')}` : purpose === 'not_recruitment' ? `Not recruitment: ${notWhy.slice(0, 2).join(', ')}` : general ? 'General mailbox, purpose not stated' : rec && not ? 'Mixed wording, purpose not clear' : 'Purpose not stated';

  // Region. A +country code and a country domain are facts; place names are used only when they sit next to the contact.
  let region: Region = 'unknown', rWhy = 'Country not stated';
  const tld = (i.email ?? '').toLowerCase().match(/\.([a-z]{2})$/)?.[1];
  if (i.phone?.startsWith('+')) { if (i.phone.startsWith('+91')) { region = 'india'; rWhy = '+91 is India'; } else { region = 'outside'; rWhy = `${i.phone.slice(0, 4)}… is not an Indian number`; } }
  else {
    const near = (re: RegExp) => nearest(hits(re, ctx).filter(h => Math.abs(h.i - mid) <= 140), mid); const pin = nearest(hits(INDIA, path), 0);
    const a = near(INDIA), b = near(ELSEWHERE);
    if (a && (!b || Math.abs(a.i - mid) <= Math.abs(b.i - mid))) { region = 'india'; rWhy = `“${a.w}” is written next to it`; }
    else if (pin) { region = 'india'; rWhy = `“${pin.w}” is in the page address`; }
    else if (b) { region = 'outside'; rWhy = `“${b.w}” is written next to it`; }
    else if (tld === 'in') { region = 'india'; rWhy = 'Email ends in .in'; }
    else if (tld) { region = 'outside'; rWhy = `Email ends in .${tld}`; }
  }
  return { purpose, region, why: `${pWhy}. ${region === 'india' ? 'India' : region === 'outside' ? 'Outside India' : 'Office unknown'}: ${rWhy}.` };
}

// Sort order on the company page: confirmed first, then India recruitment, down to clearly wrong ones.
export const rank = (c: { purpose?: string; region?: string; confirmed?: boolean }) => c.confirmed ? 100 : c.purpose === 'not_recruitment' ? -20 : c.region === 'outside' ? -10 : c.purpose === 'recruitment' ? (c.region === 'india' ? 30 : 20) : c.region === 'india' ? 10 : 0;
// Worth reaching out to: not marked as the wrong desk or the wrong country, unless Warren confirmed it.
export const usable = (c: { purpose?: string; region?: string; confirmed?: boolean }) => !!c.confirmed || (c.purpose !== 'not_recruitment' && c.region !== 'outside');
