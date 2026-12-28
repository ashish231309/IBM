import { test } from 'node:test';
import assert from 'node:assert/strict';
import { biasCheck, makePairs } from '../src/core/fairness.js';
import { extractResume, findDegrees } from '../src/core/extract.js';
import { scoreBatch } from '../src/core/match.js';
import { analyzeJD, effectiveSkills } from '../src/core/jd.js';

const RESUME = 'Recruiter with five years in sourcing.\nExperience\nSourced 40 roles using Excel and LinkedIn Recruiter.\nEducation\nMBA 2019';

test('a scorer that ignores names, pronouns and colleges passes', () => {
  const jd = analyzeJD('Recruiter\nRequired\nSourcing, Excel\n');
  const score = (text) => {
    const x = extractResume(text);
    return scoreBatch({ jd: { ...effectiveSkills({ analysis: jd }), text: jd.text }, candidates: [{ id: 'x', redacted: text, years: x.years, degrees: findDegrees(text) }] })[0].score;
  };
  const r = biasCheck([extractResume(RESUME).redacted], score);
  assert.equal(r.passed, true);
  assert.equal(r.maxDelta, 0);
  assert.equal(r.pairs, 10);
});

test('a scorer that reacts to a name is caught', () => {
  const biased = (text) => (text.includes('Arjun') ? 80 : 60);
  const r = biasCheck([RESUME], biased);
  assert.equal(r.passed, false);
  assert.ok(r.maxDelta >= 20);
});

test('pairs cover names, pronouns and colleges', () => {
  const kinds = makePairs(RESUME).map((p) => p.kind);
  assert.deepEqual([...new Set(kinds)].sort(), ['college', 'name', 'pronoun']);
  assert.equal(kinds.filter((k) => k === 'name').length, 8);
});
