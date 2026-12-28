import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeJD, effectiveSkills } from '../src/core/jd.js';

const JD = `Senior Recruiter
Required
3+ years of recruitment experience
Sourcing, Interviewing, Excel
Preferred
LinkedIn Recruiter, Python
MBA or B.Tech degree`;

test('splits must-haves and nice-to-haves by labelled section', () => {
  const a = analyzeJD(JD);
  assert.deepEqual(a.must.sort(), ['Excel', 'Interviewing', 'Recruitment'].sort());
  assert.deepEqual(a.nice, ['Python']);
  assert.equal(a.minYears, 3);
  assert.ok(a.degrees.includes('MBA'));
  assert.equal(a.title, 'Senior Recruiter');
});

test('without labelled sections, the first eight skills become must-haves', () => {
  const skills = ['Python', 'SQL', 'Excel', 'Tableau', 'Statistics', 'Pandas', 'NumPy', 'Power BI', 'Git', 'Docker'];
  const a = analyzeJD(`Data analyst role. We use ${skills.join(', ')}.`);
  assert.equal(a.must.length, 8);
  assert.equal(a.nice.length, 2);
});

test('recruiter edits add and remove skills without touching the automatic result', () => {
  const job = { title: 'X', analysis: analyzeJD(JD), edits: { addMust: ['Tally'], addNice: [], remove: ['Excel'] } };
  const eff = effectiveSkills(job);
  assert.ok(eff.must.includes('Tally'));
  assert.ok(!eff.must.includes('Excel'));
  assert.ok(job.analysis.must.includes('Excel'), 'stored analysis is unchanged');
});
