import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tooSoon, stuck, MIN_Q_SEC, TAIL_SEC } from '../src/lib/pacing.ts';

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('too soon to leave a question: under the minimum time, with time still left', () => {
  assert.equal(tooSoon(30, 20 * 60), true);            // 30 s on it, 20 minutes left
  assert.equal(tooSoon(MIN_Q_SEC - 1, 10 * 60), true);
  assert.equal(tooSoon(MIN_Q_SEC, 10 * 60), false);    // had its minimum
  assert.equal(tooSoon(30, TAIL_SEC), false);          // exam nearly over: move on freely
  assert.equal(tooSoon(null, 20 * 60), false);         // first question, or an older exam with no start time
});
test('the server applies the pacing, stamps when a question opens, and the client relays a refusal', () => {
  const t = src('../src/app/api/sessions/[id]/tool/route.ts');
  assert.match(t, /tooSoon\(t\.on_q, left\)/); assert.match(t, /asked_at=now\(\)/);
  assert.match(src('../src/lib/live-client.ts'), /out\.stay/); assert.match(src('../src/lib/live-client.ts'), /name === 'next_question'\) await this\.flushToServer\(\)/);
  assert.match(src('../db/schema.sql'), /ADD COLUMN IF NOT EXISTS asked_at/);
});
test('the stuck flag is believed only when the transcript agrees', () => {
  for (const ok of ["I don't know sir", 'No idea.', 'Sorry, I am not sure about that one', 'Hmm', 'I forgot']) assert.equal(stuck(ok, 2, 5), true, ok);
  const long = "Group A cargoes can liquefy, I don't know about the exact moisture limit but the transportable moisture limit is checked by the shipper and certified before loading begins";
  assert.equal(stuck(long, 3, 5), false);                                    // a real answer that admits one gap
  assert.equal(stuck('The stowage factor is the volume occupied by one tonne of cargo and it is used to work out how much the hold can take.', 3, 5), false);
  assert.equal(stuck("I don't know", 1, 5), false);                          // the examiner has not asked a follow-up yet
  assert.equal(stuck(null, 2, 10), false); assert.equal(stuck(null, 2, 25), true); // silence must last 20 s
});
test('a candidate who still does not know after one follow-up lets the examiner move on', () => {
  assert.match(src('../src/app/api/sessions/[id]/tool/route.ts'), /args\.candidate_does_not_know === true && stuck\(t\.latest, t\.ex_lines, t\.since_ex\)/);
  const e = src('../src/lib/examiner.ts'); assert.match(e, /candidate_does_not_know=true/); assert.match(e, /candidate_does_not_know: \{ type: Type\.BOOLEAN/);
});
test('set-up plans twice the usual questions, searches ahead only for the usual number, and the examiner is told the clock ends the exam', () => {
  const s = src('../src/app/api/sessions/route.ts');
  assert.match(s, /planSession\(planCount, ratio\)/); assert.match(s, /searchAhead\(row\.id, 25_000, target\)/);
  assert.match(src('../src/lib/examiner.ts'), /CLOCK ends the exam/);
});

test('the examiner is told to ask at least 2 and up to 4 follow-ups', () => {
  assert.match(src('../src/lib/examiner.ts'), /AT LEAST 2 and up to 4 follow-up/);
});
test('a next_question call the model dropped (candidate made a sound) is handed over as a message instead of being lost', () => {
  const c = src('../src/lib/live-client.ts');
  assert.match(c, /toolCallCancellation\?\.ids/); assert.match(c, /private offer\(out: any, why: string\)/); assert.match(c, /nc\.cancelled && !nc\.offered/);
});

test('dead air: if the candidate finished speaking and the examiner stays silent, nudge it, then reconnect from the saved transcript', () => {
  const s = readFileSync(new URL('../src/lib/live-client.ts', import.meta.url), 'utf8');
  assert.match(s, /DEAD_AIR_MS = 15_000/); assert.match(s, /this\.lastSpeech > this\.lastExaminer/);
  assert.match(s, /deadStage === 0 && quiet > DEAD_AIR_MS/); assert.match(s, /deadStage === 1 && quiet > 2 \* DEAD_AIR_MS/);
  assert.match(s, /!this\.toolBusy/); // a function call still being answered is not silence
});
