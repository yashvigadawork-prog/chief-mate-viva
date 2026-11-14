import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { q } from '@/lib/db';
import { gate, logEvent } from '@/lib/voyage/core';

const OK: Record<string, string> = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
// One CV slot. A new upload becomes the current version; older versions are kept so past emails still point at what was really sent. The file is stored untouched.
export async function POST(req: Request) {
  const g = await gate(); if (g) return g;
  const f = (await req.formData()).get('file') as File | null; if (!f || !f.size) return NextResponse.json({ error: 'Choose a file.' }, { status: 400 });
  const ext = f.name.split('.').pop()?.toLowerCase() ?? ''; if (!OK[ext]) return NextResponse.json({ error: 'Upload a PDF (preferred), DOC or DOCX file.' }, { status: 400 });
  if (f.size > 4_000_000) return NextResponse.json({ error: 'The file is over 4 MB. Please compress it.' }, { status: 400 });
  const buf = Buffer.from(await f.arrayBuffer()); if (ext === 'pdf' && buf.subarray(0, 5).toString() !== '%PDF-') return NextResponse.json({ error: 'That file is not a valid PDF.' }, { status: 400 });
  const sha = createHash('sha256').update(buf).digest('hex'); const [{ n }] = await q<{ n: number }>(`SELECT COALESCE(max(version),0)+1 AS n FROM voyage_cv`);
  await q(`UPDATE voyage_cv SET is_current=false WHERE is_current`); await q(`INSERT INTO voyage_cv(version,filename,mime,bytes,sha256,data) VALUES ($1,$2,$3,$4,$5,$6::bytea)`, [n, f.name.slice(0, 120), OK[ext], buf.length, sha, '\\x' + buf.toString('hex')]);
  await logEvent('cv', `CV ${n > 1 ? 'replaced' : 'uploaded'}: ${f.name} (version ${n}).`); return NextResponse.json({ ok: true, version: n, sha256: sha });
}
export async function GET(req: Request) {
  const g = await gate(); if (g) return g; const id = new URL(req.url).searchParams.get('id');
  const [cv] = await q<any>(id ? `SELECT * FROM voyage_cv WHERE id=$1` : `SELECT * FROM voyage_cv WHERE is_current ORDER BY id DESC LIMIT 1`, id ? [Number(id)] : []); if (!cv) return NextResponse.json({ error: 'No CV uploaded' }, { status: 404 });
  const data = Buffer.from(typeof cv.data === 'string' ? cv.data.replace(/^\\x/, '') : cv.data, 'hex');
  return new NextResponse(data, { headers: { 'content-type': cv.mime, 'content-disposition': `inline; filename="${cv.filename}"`, 'cache-control': 'private, no-store' } });
}
