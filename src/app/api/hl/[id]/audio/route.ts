import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { need } from '@/lib/hl';

export const maxDuration = 60;
const toBuf = (v: any) => typeof v === 'string' ? Buffer.from(v.startsWith('\\x') ? v.slice(2) : v, 'hex') : Buffer.from(v);

// POST ?segment=<id>|full&part=&seq=  (raw audio bytes, under 3 MB)   GET ?segment=<id>|full&part=
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'examiner'); if ('deny' in a) return a.deny;
  const u = new URL(req.url), seg = u.searchParams.get('segment') ?? 'full';
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length || buf.length > 3_000_000) return NextResponse.json({ error: 'Bad audio size' }, { status: 400 });
  const mime = (req.headers.get('content-type') || 'audio/webm').split(';')[0];
  const segId = seg === 'full' ? null : Number(seg);
  if (segId != null && !(await q(`SELECT 1 FROM hl_segments WHERE id=$1 AND session_id=$2`, [segId, id])).length) return NextResponse.json({ error: 'Unknown segment' }, { status: 404 });
  const part = Number(u.searchParams.get('part') ?? 0), seq = Number(u.searchParams.get('seq') ?? 0);
  // a retried upload replaces the same chunk instead of duplicating it (NULL segment ids never collide in a unique index)
  if (segId == null) await q(`DELETE FROM hl_audio WHERE session_id=$1 AND segment_id IS NULL AND part=$2 AND seq=$3`, [id, part, seq]);
  await q(`INSERT INTO hl_audio(session_id,segment_id,part,seq,mime,data,bytes) VALUES ($1,$2,$3,$4,$5,$6::bytea,$7) ON CONFLICT DO NOTHING`, [id, segId, part, seq, mime, '\\x' + buf.toString('hex'), buf.length]);
  return NextResponse.json({ ok: true, bytes: buf.length });
}
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await need(id, 'examiner'); if ('deny' in a) {
    // the candidate (owner) may listen after the viva is scored; need() above already allows owner for 'examiner'.
    return a.deny; }
  const u = new URL(req.url), seg = u.searchParams.get('segment') ?? 'full';
  const rows = seg === 'full'
    ? await q<any>(`SELECT mime, data FROM hl_audio WHERE session_id=$1 AND segment_id IS NULL AND part=$2 ORDER BY seq`, [id, Number(u.searchParams.get('part') ?? 0)])
    : await q<any>(`SELECT mime, data FROM hl_audio WHERE session_id=$1 AND segment_id=$2 ORDER BY seq`, [id, Number(seg)]);
  if (!rows.length) return NextResponse.json({ error: 'No audio (it may have passed its retention period)' }, { status: 404 });
  const all = Buffer.concat(rows.map(r => toBuf(r.data))); const mime = rows[0].mime;
  const range = req.headers.get('range')?.match(/bytes=(\d*)-(\d*)/);
  if (range) { const s = range[1] ? +range[1] : 0, e = range[2] ? Math.min(+range[2], all.length - 1) : all.length - 1;
    return new NextResponse(all.subarray(s, e + 1), { status: 206, headers: { 'content-type': mime, 'accept-ranges': 'bytes', 'content-range': `bytes ${s}-${e}/${all.length}`, 'content-length': String(e - s + 1) } }); }
  return new NextResponse(all, { headers: { 'content-type': mime, 'accept-ranges': 'bytes', 'content-length': String(all.length), 'cache-control': 'private, max-age=60' } });
}
