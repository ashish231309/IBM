import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importResume, jdSuggestions, toLines, checkProfile, emptyProfile } from '../src/core/builder.js';
import { analyzeJD } from '../src/core/jd.js';

const RESUME = `Asha Verma
asha@example.com
Summary
Recruiter for tech roles.
Skills
Excel, Sourcing
Experience
Recruiter, Foo, Jan 2021 - Present
- Sourced 40 roles
Education
MBA 2019`;

test('import copies what is in the resume and adds nothing', () => {
  const p = importResume(RESUME);
  assert.equal(p.name, 'Asha Verma');
  assert.deepEqual(p.skills.sort(), ['Excel', 'Sourcing']);
  assert.equal(p.experience[0].bullets[0], 'Sourced 40 roles');
  assert.equal(p.certifications.length, 0);
});

test('job keywords become questions, never automatic additions', () => {
  const p = importResume(RESUME);
  const jd = analyzeJD('Analyst\nRequired\nExcel, Tableau, SQL\n');
  const sugg = jdSuggestions(p, jd);
  assert.ok(sugg.some((s) => s.skill === 'Tableau'));
  assert.ok(!sugg.some((s) => s.skill === 'Excel'), 'skills already present are not suggested');
  assert.ok(sugg.every((s) => s.question.includes('Add it only if yes')));
  assert.deepEqual(p.skills.sort(), ['Excel', 'Sourcing'], 'profile is unchanged');
});

test('toLines produces one column in a fixed order', () => {
  const kinds = toLines(importResume(RESUME)).map((l) => l.t);
  assert.equal(kinds[0], 'name');
  assert.ok(kinds.indexOf('h') < kinds.indexOf('bullet'));
});

test('checkProfile warns about missing essentials', () => {
  const { warnings } = checkProfile(emptyProfile());
  assert.ok(warnings.some((w) => w.includes('name')));
  assert.ok(warnings.some((w) => w.includes('email or phone')));
});
