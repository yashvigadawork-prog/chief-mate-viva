import test from 'node:test';
import assert from 'node:assert/strict';
import { problems } from '../src/lib/voyage/checks.ts';
import { DEFAULTS, fill, greetName, splitSubject, templateFor } from '../src/lib/voyage/template.ts';

const draft = (company: string, name?: string, line: string | null = 'I value your focus on crew training, and I hope to be a good fit for your fleet.') => {
  const { subject, body } = splitSubject(fill(DEFAULTS.tpl_initial, { name: greetName(name), company, line }));
  return { subject: subject!, body };
};

test('the first email is the template with only the placeholders filled', () => {
  const { subject, body } = draft('ABC Marine', 'Priya Menon');
  assert.equal(subject, 'Application for Second Officer | available immediately | Warren Fernandes');
  assert.ok(body.startsWith('Dear Priya,\n\nI am writing to apply for the position of Second Officer with ABC Marine.'));
  assert.ok(body.includes('during my cadetship and training with Anglo-Eastern.'));
  assert.ok(body.includes('I value your focus on crew training'));
  assert.ok(!/\{[^}]+\}/.test(body + subject), 'no placeholder left behind');
});
test('writing to Anglo-Eastern itself says "your company"', () => assert.ok(draft('Anglo-Eastern Ship Management').body.includes('cadetship and training with your company.')));
test('no named contact greets the Crewing Team', () => assert.ok(draft('ABC Marine').body.startsWith('Dear Crewing Team,')));
test('titles are kept in the greeting', () => { assert.equal(greetName('Capt. Singh'), 'Capt. Singh'); assert.equal(greetName('Mr'), 'Crewing Team'); assert.equal(greetName('  '), 'Crewing Team'); });
test('a "$" in a company name is not treated as a replacement pattern', () => assert.ok(fill('with {Company}.', { name: 'x', company: 'A$&B' }).includes('A$&B')));
test('the template is edited by Warren; empty falls back to the original', () => { assert.equal(templateFor({}, 'tpl_initial'), DEFAULTS.tpl_initial); assert.equal(templateFor({ tpl_initial: '  ' }, 'tpl_initial'), DEFAULTS.tpl_initial); assert.equal(templateFor({ tpl_initial: 'mine' }, 'tpl_initial'), 'mine'); });
test('follow-ups have no subject of their own and no company line', () => { for (const k of ['tpl_followup1', 'tpl_followup2', 'tpl_retouch'] as const) { assert.equal(splitSubject(DEFAULTS[k]).subject, null); assert.ok(!DEFAULTS[k].includes('{Company line}')); } });
test('LinkedIn default fits in 300 characters', () => assert.ok(fill(DEFAULTS.tpl_linkedin, { name: 'Priya', company: 'Anglo-Eastern Ship Management' }).length <= 300));

test('the default first email passes every check', () => { const d = draft('ABC Marine', 'Priya Menon'); assert.deepEqual(problems(d, 'ABC Marine'), []); });
test('an unfilled placeholder is flagged', () => assert.ok(problems({ subject: 'Application for Second Officer', body: 'Dear {Name}, ABC Marine' }, 'ABC Marine').some(x => /placeholder/.test(x))));
test('"I am writing to" is allowed', () => assert.deepEqual(problems({ subject: 'Application for Second Officer | available now', body: 'Dear Priya,\n\nI am writing to apply to ABC Marine as Second Officer.' }, 'ABC Marine'), []));
test('stock phrases are flagged', () => assert.ok(problems({ body: 'I hope this email finds you well. ABC Marine' }, 'ABC Marine').some(x => /Stock phrase/.test(x))));
test('a generic greeting is flagged', () => assert.ok(problems({ body: 'Dear Sir/Madam, ABC Marine' }, 'ABC Marine').some(x => /generic greeting/.test(x))));
test('very long emails are flagged', () => assert.ok(problems({ body: 'ABC Marine ' + 'word '.repeat(230) }, 'ABC Marine').some(x => /words/.test(x))));
