import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atsReadiness } from '../src/core/ats.js';

const GOOD = `Asha Verma
asha.verma@example.com | +91 98765 43210
Summary
Recruiter focused on technology hiring.
Experience
Senior Recruiter, Acme Ltd, Jan 2021 – Mar 2023
- Reduced time to hire by 20% across five teams
- Sourced 120 candidates a month using LinkedIn Recruiter
- Ran structured interviews for engineering roles
- Managed offer negotiation and onboarding
Education
MBA, Human Resources, 2020
Skills
Recruitment, Interviewing, Excel, Python
Projects and details that take the resume past two hundred and fifty words, with more text about hiring, interviews, candidate experience, process improvement, reporting, dashboards, and stakeholder work over several quarters and teams.`;

test('a clean resume passes most checks', () => {
  const r = atsReadiness(GOOD);
  assert.ok(r.score >= 80, `score was ${r.score}`);
  assert.ok(r.checks.find((c) => c.id === 'email').pass);
  assert.ok(r.checks.find((c) => c.id === 'layout').pass);
});

test('an empty or image-only file fails the readable check', () => {
  const r = atsReadiness('   ');
  assert.equal(r.checks.find((c) => c.id === 'readable').pass, false);
  assert.ok(r.score < 50);
});

test('table-like layout fails the layout check', () => {
  const table = GOOD + '\n' + Array.from({ length: 12 }, (_, i) => `Skill ${i} | Level | Years\t3`).join('\n');
  assert.equal(atsReadiness(table).checks.find((c) => c.id === 'layout').pass, false);
});

test('mixed date formats fail the dates check', () => {
  const mixed = GOOD + '\nSales, Foo, 03/2019 - 06/2020\nIntern, Bar, 2018 - 2019';
  assert.equal(atsReadiness(mixed).checks.find((c) => c.id === 'dates').pass, false);
});

test('every failed check carries a fix', () => {
  for (const c of atsReadiness('hello').checks) if (!c.pass) assert.ok(c.fix.length > 10);
});
