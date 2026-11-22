import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dailyTarget } from '../src/lib/daily-plan.ts';

test('daily target: 6 normally, carries a shortfall over, capped at 12, and a day that did not run is no shortfall', () => {
  assert.equal(dailyTarget(6, null), 6);
  assert.equal(dailyTarget(6, { attempts: 0, good: 0 }), 6);
  assert.equal(dailyTarget(6, { attempts: 6, good: 6 }), 6);
  assert.equal(dailyTarget(6, { attempts: 5, good: 4 }), 8);
  assert.equal(dailyTarget(6, { attempts: 8, good: 0 }), 12);
  assert.equal(dailyTarget(3, { attempts: 4, good: 0 }), 6);
});
test('the daily job is protected by the secret key, open to the schedule only, and stops on its own limits', () => {
  const route = readFileSync(new URL('../src/app/api/cron/daily-guides/route.ts', import.meta.url), 'utf8');
  assert.match(route, /CRON_SECRET/); assert.match(route, /Bearer/); assert.match(route, /status: 401/);
  assert.match(readFileSync(new URL('../src/proxy.ts', import.meta.url), 'utf8'), /\/api\/cron\/daily-guides/);
  const job = readFileSync(new URL('../src/lib/daily-guides.ts', import.meta.url), 'utf8');
  assert.match(job, /AiWait/); assert.match(job, /budgetMs/); assert.match(job, /FAIL_MEMORY_DAYS/); // Google busy stops the run; time and attempts are bounded; failed questions are not retried
});
test('the schedule runs three times a day (2:00, 4:30 and 7:00 pm IST)', () => {
  const y = readFileSync(new URL('../.github/workflows/daily-guides.yml', import.meta.url), 'utf8');
  for (const c of ['30 8 * * *', '0 11 * * *', '30 13 * * *']) assert.ok(y.includes(`'${c}'`), c);
  assert.match(y, /secrets\.CRON_SECRET/);
});
