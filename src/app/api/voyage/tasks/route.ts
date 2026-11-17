import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { gate } from '@/lib/voyage/core';
import { syncTasks, TODAY } from '@/lib/voyage/tasks';

const DATE = /^\d{4}-\d{2}-\d{2}$/; const COLS = `id, title, notes, to_char(due,'YYYY-MM-DD') AS due, status, kind, href, company_id, person_id, (key IS NOT NULL) AS auto, done_at`;
export async function GET() {
  const g = await gate(); if (g) return g; await syncTasks();
  return NextResponse.json({ today: (await q<any>(`SELECT to_char(${TODAY},'YYYY-MM-DD') AS t`))[0].t,
    open: await q(`SELECT ${COLS} FROM voyage_tasks WHERE status IN ('suggested','todo') ORDER BY due NULLS LAST, id`),
    done: await q(`SELECT ${COLS} FROM voyage_tasks WHERE status='done' ORDER BY done_at DESC LIMIT 20`),
    companies: await q(`SELECT id, name FROM voyage_companies ORDER BY name`) });
}
export async function POST(req: Request) {
  const g = await gate(); if (g) return g; const b = await req.json(); const due = b.due ? String(b.due) : null;
  if (due && !DATE.test(due)) return NextResponse.json({ error: 'That date is not valid.' }, { status: 400 });
  try {
    if (b.action === 'add') { const title = String(b.title ?? '').trim().slice(0, 200); if (!title) return NextResponse.json({ error: 'Write what needs doing.' }, { status: 400 });
      const href = b.href && String(b.href).startsWith('/voyage') ? String(b.href) : null;
      await q(`INSERT INTO voyage_tasks(title,notes,due,kind,href,company_id,status) VALUES ($1,$2,$3,'other',$4,$5,'todo')`, [title, String(b.notes ?? '').trim() || null, due, href, b.companyId ? Number(b.companyId) : null]); return NextResponse.json({ ok: true }); }
    const id = Number(b.id); if (!id) return NextResponse.json({ error: 'No task' }, { status: 400 });
    if (b.action === 'approve') await q(`UPDATE voyage_tasks SET status='todo', due=COALESCE($2::date, due) WHERE id=$1 AND status='suggested'`, [id, due]);
    else if (b.action === 'dismiss') await q(`UPDATE voyage_tasks SET status='dismissed' WHERE id=$1 AND status='suggested'`, [id]);
    else if (b.action === 'done') await q(`UPDATE voyage_tasks SET status=$2, done_at=CASE WHEN $2='done' THEN now() END WHERE id=$1 AND status IN ('todo','done')`, [id, b.done === false ? 'todo' : 'done']);
    else if (b.action === 'due') await q(`UPDATE voyage_tasks SET due=$2 WHERE id=$1`, [id, due]);
    else if (b.action === 'delete') { await q(`DELETE FROM voyage_tasks WHERE id=$1 AND key IS NULL`, [id]); await q(`UPDATE voyage_tasks SET status='dismissed' WHERE id=$1 AND key IS NOT NULL`, [id]); } // auto-made tasks are hidden, not deleted, so they are not suggested again
    else return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e: any) { return NextResponse.json({ error: String(e.message).slice(0, 300) }, { status: 500 }); }
}
