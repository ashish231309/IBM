import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidateTips, interviewQuestions } from '../src/core/advice.js';
import { analyzeJD } from '../src/core/jd.js';

const RESUME = `Ravi Kumar
ravi@example.com
Experience
Developer, Foo, Jan 2022 - Dec 2023
- Responsible for backend work
- Worked on reporting
Skills
Python, Excel`;

test('tips never penalise a career gap', () => {
  const tips = candidateTips(RESUME, null).map((t) => t.text).join(' ').toLowerCase();
  assert.ok(!tips.includes('gap'));
  assert.ok(!tips.includes('unemploy'));
});

test('missing job skills are phrased as "only if you have used it", never as a claim', () => {
  const jd = analyzeJD('Analyst\nRequired\nPython, SQL, Power BI\n');
  const tips = candidateTips(RESUME, jd).map((t) => t.text);
  const sqlTip = tips.find((t) => t.includes('SQL'));
  assert.ok(sqlTip, 'expected a tip about SQL');
  assert.ok(/only|if you have used/i.test(sqlTip));
});

test('weak verbs are flagged', () => {
  const tips = candidateTips(RESUME, null).map((t) => t.text).join(' ');
  assert.ok(tips.includes('action verb'));
});

test('interview questions are capped and rule-based', () => {
  const jd = analyzeJD('Analyst\nRequired\nPython, SQL, Power BI, Docker\n');
  const qs = interviewQuestions(jd, { missingMust: ['SQL', 'Docker'], matched: ['Python'], years: 2 });
  assert.ok(qs.length >= 2 && qs.length <= 6);
  assert.ok(qs.some((q) => q.includes('SQL')));
});
