import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreBatch } from '../src/core/match.js';
import { extractResume } from '../src/core/extract.js';
import { analyzeJD } from '../src/core/jd.js';

const JD = analyzeJD(`Data Analyst
Required
2+ years
Python, SQL, Power BI
Preferred
Docker`);
const jd = { ...JD, text: JD.text };
const cand = (id, text) => { const x = extractResume(text); return { id, redacted: x.redacted, years: x.years, degrees: x.degrees, skills: x.skills }; };

const strong = cand('s', 'Analyst\nJan 2020 - Present\nBuilt dashboards in Power BI, wrote SQL queries, automated Python ETL. Docker for deployment.');
const weak = cand('w', 'Trainee\nJan 2026 - Feb 2026\nAttended workshops on marketing.');

test('scores stay within 0 to 100 and are whole numbers', () => {
  for (const r of scoreBatch({ jd, candidates: [strong, weak] })) {
    assert.ok(r.score >= 0 && r.score <= 100);
    assert.equal(Math.round(r.score), r.score);
  }
});

test('the stronger resume ranks first, and results are sorted high to low', () => {
  const res = scoreBatch({ jd, candidates: [weak, strong] });
  assert.equal(res[0].id, 's');
  assert.ok(res[0].score > res[1].score);
});

test('mustMet and missingMust agree with the resume text', () => {
  const [r] = scoreBatch({ jd, candidates: [weak] });
  assert.equal(r.mustTotal, 3);
  assert.equal(r.mustMet, 0);
  assert.deepEqual(r.missingMust, ['Python', 'SQL', 'Power BI']);
});

test('hard filter moves resumes missing a must-have to the bottom', () => {
  const res = scoreBatch({ jd, candidates: [weak, strong], hardFilter: true });
  assert.equal(res[0].id, 's');
  assert.equal(res[1].filtered, true);
});

test('no skills defined gives a neutral skill score and says so', () => {
  const [r] = scoreBatch({ jd: { must: [], nice: [], minYears: 0, degrees: [], text: 'Hello world analyst role' }, candidates: [weak] });
  assert.equal(r.breakdown.skill, 50);
  assert.ok(r.explanation[0].includes('neutral'));
});

test('a required degree that is missing lowers the education component', () => {
  const j = { ...jd, degrees: ['MBA'] };
  const [r] = scoreBatch({ jd: j, candidates: [weak] });
  assert.equal(r.breakdown.education, 40);
});

test('the same input always gives the same ranking', () => {
  const a = scoreBatch({ jd, candidates: [strong, weak] });
  const b = scoreBatch({ jd, candidates: [strong, weak] });
  assert.deepEqual(a, b);
});
