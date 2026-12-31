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

// ---- citations and meaning matches ----
import { scoreBatch as scoreWithSem } from '../src/core/match.js';
import { semanticSkillMatches } from '../src/core/ai-semantic.js';

const CV = 'Asha Verma\nRecruiter\nUsed MS Excel to track hiring\nLed recruiters across three cities';
const JD2 = { must: ['Excel', 'Talent Acquisition'], nice: [], minYears: 0, degrees: [], text: 'role' };

test('every matched skill carries the resume line it was found in', () => {
  const [r] = scoreWithSem({ jd: JD2, candidates: [{ id: 'a', redacted: CV, years: 3, degrees: [] }] });
  assert.deepEqual(r.citations.map((c) => [c.skill, c.source, c.byMeaning]), [['Excel', 'Used MS Excel to track hiring', false]]);
  assert.deepEqual(r.matched, ['Excel']);
  assert.deepEqual(r.missingMust, ['Talent Acquisition']);
});

test('a meaning match counts as found, cites its line, and is labelled as such', () => {
  const semantic = { a: new Map([['Talent Acquisition', { line: 'Led recruiters across three cities', score: 0.91 }]]) };
  const [r] = scoreWithSem({ jd: JD2, candidates: [{ id: 'a', redacted: CV, years: 3, degrees: [] }], semantic });
  assert.deepEqual(r.missingMust, []);
  const ta = r.citations.find((c) => c.skill === 'Talent Acquisition');
  assert.equal(ta.byMeaning, true);
  assert.equal(ta.source, 'Led recruiters across three cities');
  assert.ok(r.explanation.some((x) => x.includes('matched by meaning')));
});

test('without a semantic result, a skill with no line is not matched', () => {
  const [r] = scoreWithSem({ jd: JD2, candidates: [{ id: 'a', redacted: 'Asha\nNo relevant words here at all', years: 0, degrees: [] }] });
  assert.deepEqual(r.matched, []);
  assert.equal(r.citations.length, 0);
});

test('semantic matching keeps only pairs at or above the threshold', async () => {
  // Fake vectors: unit length, chosen so the first pair is close and the second is not.
  const table = { 'Talent Acquisition': [1, 0], 'led recruiters': [0.96, 0.28], 'built payroll': [0, 1] };
  const embed = async (texts) => texts.map((t) => Float32Array.from(table[t]));
  const out = await semanticSkillMatches({ skills: ['Talent Acquisition'], lines: ['led recruiters', 'built payroll'], embed, threshold: 0.85 });
  assert.equal(out.get('Talent Acquisition').line, 'led recruiters');
  const none = await semanticSkillMatches({ skills: ['Talent Acquisition'], lines: ['built payroll'], embed, threshold: 0.85 });
  assert.equal(none.size, 0);
});
