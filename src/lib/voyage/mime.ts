import { randomBytes } from 'node:crypto';

export const b64u = (b: Buffer) => b.toString('base64url'); const wrap = (b: Buffer) => b.toString('base64').replace(/(.{76})/g, '$1\r\n');
const hdr = (s: string) => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`;

// Builds the exact message that goes out: text body + the unchanged CV file.
export function buildMime(o: { to: string; subject: string; body: string; cv: { filename: string; mime: string; data: Buffer }; inReplyTo?: string | null }) {
  const b = `voy_${randomBytes(12).toString('hex')}`; const L = [`To: ${o.to}`, `Subject: ${hdr(o.subject)}`, 'MIME-Version: 1.0'];
  if (o.inReplyTo) L.push(`In-Reply-To: ${o.inReplyTo}`, `References: ${o.inReplyTo}`);
  L.push(`Content-Type: multipart/mixed; boundary="${b}"`, '', `--${b}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(Buffer.from(o.body)), `--${b}`,
    `Content-Type: ${o.cv.mime}; name="${o.cv.filename.replace(/"/g, '')}"`, `Content-Disposition: attachment; filename="${o.cv.filename.replace(/"/g, '')}"`, 'Content-Transfer-Encoding: base64', '', wrap(o.cv.data), `--${b}--`, '');
  return L.join('\r\n');
}
