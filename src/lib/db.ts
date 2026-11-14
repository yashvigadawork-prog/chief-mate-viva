import { neon, Pool } from '@neondatabase/serverless';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
const http = neon(process.env.DATABASE_URL);

// Retry once on a dropped connection (Neon can wake from sleep on the first call).
export async function q<T = Record<string, any>>(text: string, params: unknown[] = []): Promise<T[]> {
  try { return (await http.query(text, params)) as T[]; }
  catch (e) { await new Promise(r => setTimeout(r, 400)); return (await http.query(text, params)) as T[]; }
}

// Several statements that must succeed or fail together.
export async function tx(steps: [string, unknown[]][]) {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    for (const [t, p] of steps) await c.query(t, p);
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; }
  finally { c.release(); await pool.end(); }
}
