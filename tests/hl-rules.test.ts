// Pins down how the human-led viva behaves TODAY (REQUIREMENTS.md H-02, H-04, H-06), so a later change to these rules has to be deliberate: the test that guards a rule is edited in the same commit that changes it.
// These read the source, because the routes need a signed-in browser to call. They are a safety net, not a replacement for trying the flow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const files = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(p) ? [p] : []; });
const src = files('src');
const read = (p: string) => readFileSync(p, 'utf8');
const PACKS = 'src/app/api/hl/[id]/packs/route.ts', START = 'src/app/api/hl/[id]/start/route.ts', PLAN = 'src/app/api/hl/[id]/plan/route.ts', STATE = 'src/app/api/hl/[id]/state/route.ts';
const fn = (s: string, name: string) => { const a = s.indexOf(`export async function ${name}`); const rest = s.slice(a + 1); const b = rest.search(/\nexport async function /); return b < 0 ? s.slice(a) : s.slice(a, a + 1 + b); };

// H-04 (changed in Step 5, on the owner's decision): only two places may set a pack to approved: the owner-only PUT in the packs route, and maybeAutoApprove in hl-pack.ts,
// which runs only when AUTO_APPROVE_PACKS=1 and PACK_QUOTES=1, only for a pack that passed every automatic check, never for a guest. The owner can reject (un-approve) any pack.
const HLPACK = 'src/lib/hl-pack.ts';
test('H-04: only the owner-only PUT and the guarded automatic approval set a pack to approved', () => {
  const setters = src.filter(f => /SET[^`;]*status ?= ?'approved'/.test(read(f)));
  assert.deepEqual(setters.sort(), [HLPACK, PACKS].sort());
  assert.ok(fn(read(PACKS), 'PUT').includes("need(id, 'owner')"), 'approving by hand must require the owner');
  assert.match(read(PACKS), /approved_by='owner'/);
});
test('H-04: automatic approval is off unless both switches are set, needs the pure decision to pass, and is marked approved_by auto', () => {
  const s = read(HLPACK);
  assert.match(s, /process\.env\.AUTO_APPROVE_PACKS === '1' && packQuotesOn\(\)/);
  const auto = s.slice(s.indexOf('export async function maybeAutoApprove'), s.indexOf('// Drafts a private examiner'));
  assert.match(auto, /if \(!on\) return false/); assert.match(auto, /autoApproveDecision\(/); assert.match(auto, /if \(!d\.ok\) return false/);
  assert.ok(auto.indexOf('if (!d.ok) return false') < auto.indexOf("SET status='approved'"), 'the decision must come before the update');
  assert.match(auto, /approved_by=\$2/); assert.match(auto, /'auto_minor' : 'auto'/); assert.match(auto, /status='draft'/); // only a draft can be auto-approved, never a rejected pack
});
test('H-04: automatic approval is applied once, right after a pack is saved, and nowhere else', () => {
  const callers = src.filter(f => f !== HLPACK && /maybeAutoApprove\(/.test(read(f))); assert.deepEqual(callers, []);
  assert.equal((read(HLPACK).match(/maybeAutoApprove\(/g) ?? []).length, 2); // the definition and the one call in draftPack
});
test('H-04: the owner can reject an approved pack (un-approve)', () => assert.match(fn(read(PACKS), 'PUT'), /decision === 'reject'[^\n]*status='rejected'/));
test('only the owner can draft packs or read them for review', () => {
  const s = read(PACKS);
  assert.ok(fn(s, 'POST').includes("need(id, 'owner')")); assert.ok(fn(s, 'GET').includes("need(id, 'owner')"));
});
test('H-04: a pack with fewer than 2 sourced essential points, or no model answer, cannot be approved', () => {
  const put = fn(read(PACKS), 'PUT'); assert.match(put, /essential_points\.length < 2 \|\| !pack\.model_answer\.length/); assert.match(put, /status: 400/);
});
test('H-04: starting is refused until every question has an approved pack, and only from the prepare phase', () => {
  const s = read(START);
  assert.match(s, /phase !== 'prepare'[\s\S]*409/); assert.match(s, /status='approved'/); assert.match(s, /have no approved reference pack/);
  assert.ok(s.indexOf('have no approved reference pack') < s.indexOf("phase='consent'"), 'the refusal must come before the viva moves on');
});
test('H-06: the approved pack and the question wording are copied into the session when it starts', () => {
  assert.match(read(START), /pack_snapshot=\(SELECT pack FROM reference_packs WHERE id=\$2\)/); assert.match(read(START), /question_version=/);
});
test('the plan cannot be changed once the viva has started', () => { const s = read(PLAN); assert.match(fn(s, 'POST'), /phase !== 'prepare'[\s\S]*409/); });
test('H-02: the candidate view is owner-only and is built before any private material is read', () => {
  assert.match(read(STATE), /view === 'candidate' \? 'owner' : 'examiner'/);
  const s = read('src/lib/hl-state.ts');
  const candidate = s.indexOf("if (view === 'candidate')"), firstPrivate = s.indexOf('pack_snapshot');
  assert.ok(candidate > 0 && firstPrivate > candidate, 'the candidate branch must return before pack_snapshot is read');
  assert.match(s.slice(candidate, firstPrivate), /return base/);
  assert.match(s, /if \(covered\) return \{ \.\.\.base, covered: true \}/);
});
// A new place that reads the frozen pack text could leak it to the candidate. Adding one has to be a deliberate edit here.
test('H-02: the set of files that read the frozen pack text is exactly the reviewed list', () => {
  const readers = src.filter(f => read(f).includes('pack_snapshot')).sort();
  assert.deepEqual(readers, [
    'src/app/api/hl/[id]/ai/route.ts', 'src/app/api/hl/[id]/review/route.ts', 'src/app/api/hl/[id]/start/route.ts', 'src/app/human/[id]/report/page.tsx',
    'src/components/human-review.tsx', 'src/lib/hl-finalize.ts', 'src/lib/hl-state.ts'].sort());
});

// Fast-start Step 2: automatic swap is owner-only (it can lead to more Google requests) and works through its own helper; Replace keeps its own code.
test('the swap action requires the owner and uses the swap helper; Replace is unchanged and does not touch swap columns', () => {
  const s = read(PLAN), post = fn(s, 'POST');
  assert.match(post, /action === 'swap'[\s\S]{0,200}need\(id, 'owner'\)[\s\S]{0,200}swapSlot\(/);
  const replace = post.slice(post.indexOf("b.action === 'replace'"), post.indexOf("b.action === 'add'"));
  assert.ok(replace.length > 50 && !/swap/.test(replace), 'Replace must stay as it was');
});

test('auto setup is owner-only, regenerate is unchanged, and the packs route lets only one draft per question run', () => {
  const post = fn(read(PLAN), 'POST');
  assert.match(post, /action === 'auto_setup'[\s\S]{0,200}need\(id, 'owner'\)[\s\S]{0,300}planWithPacks\(/);
  const regen = post.slice(post.indexOf("b.action === 'regenerate'"), post.indexOf("b.action === 'auto_setup'"));
  assert.match(regen, /planSession\(/); assert.doesNotMatch(regen, /planWithPacks/, 'Regenerate must keep the plain plan');
  assert.match(fn(read(PACKS), 'POST'), /withDraftLock\(/);
});

test('Make me a viva asks before replacing a list that already has ready packs, and a run never waits for Google more than 30 minutes', () => {
  const s = read('src/components/human-prepare.tsx');
  assert.match(s, /slotState\(x, new Set\(\)\) === 'ready'\) && !window\.confirm\(/);
  assert.match(s, /30 \* 60_000\) return 'Google has been busy/);
});
