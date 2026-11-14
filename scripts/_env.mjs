import { readFileSync } from 'node:fs';
import { Pool, neonConfig } from '@neondatabase/serverless';
try {
  for (const l of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) {
    const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch {}
neonConfig.webSocketConstructor = WebSocket; // built into Node 22+
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const q = (text, params) => pool.query(text, params).then(r => r.rows);
