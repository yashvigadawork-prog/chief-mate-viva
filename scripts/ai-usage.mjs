// Prints the last 7 days of model use, by day, task and model. See AI_RULES.md.
import { q, pool } from './_env.mjs';
const rows = await q(`SELECT to_char(at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS day, task, COALESCE(model,'-') AS model, count(*)::int AS calls, count(*) FILTER (WHERE NOT ok)::int AS failed,
  COALESCE(sum(input),0)::int AS input, COALESCE(sum(cached),0)::int AS cached, COALESCE(sum(thinking),0)::int AS thinking, COALESCE(sum(output),0)::int AS output
  FROM ai_usage WHERE at > now() - interval '7 days' GROUP BY 1,2,3 ORDER BY 1 DESC, 2`).catch(() => null);
if (!rows) console.log('No ai_usage table yet. It is created on the first model call.');
else if (!rows.length) console.log('No model calls recorded in the last 7 days.');
else { console.log('day        task                 model                  calls fail   input cached thinking  output'); for (const r of rows) console.log(`${r.day} ${r.task.padEnd(20)} ${r.model.padEnd(22)} ${String(r.calls).padStart(5)} ${String(r.failed).padStart(4)} ${String(r.input).padStart(7)} ${String(r.cached).padStart(6)} ${String(r.thinking).padStart(8)} ${String(r.output).padStart(7)}`); }
await pool.end();
