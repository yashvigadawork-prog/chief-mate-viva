import { q } from '@/lib/db';
import { PageTitle, Wave } from '@/components/maritime';
import { SYLLABUS_GAPS } from '../../../../data/syllabus.mjs';

export const dynamic = 'force-dynamic';

export default async function Coverage() {
  const [[c], rows, files] = await Promise.all([
    q<any>(`SELECT count(*) FILTER (WHERE kind='supplied')::int sup, count(*) FILTER (WHERE kind='supplied' AND topic_code IS NULL)::int untagged, count(*) FILTER (WHERE kind='syllabus')::int syl, (SELECT count(*) FROM material_chunks)::int chunks FROM questions`),
    q<any>(`SELECT t.code, t.title,
        count(qu.id) FILTER (WHERE qu.kind='supplied')::int AS sup, count(qu.id) FILTER (WHERE qu.kind='syllabus')::int AS syl,
        (SELECT count(*) FROM session_questions sq JOIN sessions s ON s.id=sq.session_id WHERE sq.topic_code=t.code AND sq.status='asked' AND s.status='completed' AND sq.material_quality<>'strong')::int AS thin,
        (SELECT count(*) FROM search_log l JOIN session_questions sq ON sq.id=l.session_question_id WHERE sq.topic_code=t.code)::int AS web
      FROM topics t LEFT JOIN questions qu ON qu.topic_code=t.code WHERE t.is_leaf GROUP BY t.code,t.title,t.sort ORDER BY t.sort`),
    q<any>(`SELECT doc, count(*)::int n FROM material_chunks GROUP BY doc ORDER BY doc`),
  ]);
  return (
    <>
      <PageTitle eyebrow="What the app knows, and what it does not" title="Coverage" />
      <div className="grid gap-4 md:grid-cols-3">
        {[['Real surveyor/captain questions', c.sup], ['Of those, not matched to a topic', c.untagged], ['Questions built from the syllabus', c.syl]].map(([l, v]) => <div key={l as string} className="rounded-xl border bg-white p-4"><p className="text-xs uppercase tracking-wider text-muted-foreground">{l}</p><p className="mt-1 font-serif text-3xl text-navy">{(v as number).toLocaleString()}</p></div>)}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">Topic tags on real questions are matched by keyword rules, so a few may be tagged loosely. Questions the rules could not place are kept untagged and are never asked. {c.chunks} study-material pieces are searchable.</p>
      <section className="mt-8"><h2 className="text-2xl font-semibold text-navy">By topic</h2><Wave className="my-2" />
        <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-sm"><thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Topic</th><th className="p-3">Real Qs</th><th className="p-3">Syllabus Qs</th><th className="p-3">Thin material (asked)</th><th className="p-3">Web searches</th></tr></thead>
          <tbody>{rows.map((r: any) => <tr key={r.code} className="border-t transition-colors hover:bg-accent/40"><td className="p-3"><span className="font-semibold text-navy">{r.code}</span> {r.title}</td><td className="tnum p-3">{r.sup}</td><td className="tnum p-3">{r.syl}</td><td className="tnum p-3">{r.thin}</td><td className="tnum p-3">{r.web}</td></tr>)}</tbody></table></div></section>
      <section className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border bg-white p-4"><h2 className="font-serif text-xl text-navy">Known gaps</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
            {SYLLABUS_GAPS.map((g: string) => <li key={g}>{g}</li>)}
            <li>“HIMT adv oil tanker.pdf” (303 pages) is scanned pictures with no readable text, so it is not searchable yet.</li>
            <li>Not in your uploaded material (so the examiner will search the web, and flag it): the IMSBC Code itself, ISGOTT, the IMDG Code text, SOLAS, MARPOL and the IGC/IBC Codes.</li>
          </ul></div>
        <div className="rounded-xl border bg-white p-4"><h2 className="font-serif text-xl text-navy">Searchable study files</h2>
          <ul className="mt-2 space-y-1 text-sm text-muted-foreground">{files.map((f: any) => <li key={f.doc} className="flex justify-between gap-3"><span className="truncate">{f.doc}</span><span className="tnum">{f.n}</span></li>)}</ul></div>
      </section>
    </>
  );
}
