import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateExtraction, extractSkills } from '../src/core/ai-extract.js';
import { checkRewrite, scoreGuard } from '../src/core/ai-ground.js';
import { citeReasons } from '../src/core/ai-cite.js';
import { bestSemanticMatch, precisionAtK } from '../src/core/ai-semantic.js';
import { askJSON } from '../src/core/llm.js';

const RESUME = `Asha Verma
asha@example.com
Recruiter at Foo Ltd, Jan 2021 - Present
- Screened about 200 candidates a month
- Used MS Excel to track hiring
Skills: Excel, Sourcing
MBA 2019`;

const reply = (content) => async () => ({ ok: true, json: async () => ({ choices: [{ message: { content } }] }) });
const AI = { baseUrl: 'https://provider.test/v1', apiKey: 'k', model: 'm' };

test('validation accepts the form and rejects any extra or wrong field', () => {
  assert.deepEqual(validateExtraction({ skills: ['Excel', 'Excel'], years: 3, degree: null }), { skills: ['Excel'], years: 3, degree: null });
  assert.equal(validateExtraction({ skills: [], years: 3, degree: null, salary: 9 }), null, 'extra field');
  assert.equal(validateExtraction({ skills: [], years: '3', degree: null }), null, 'years must be a number');
  assert.equal(validateExtraction({ skills: [], years: 99, degree: null }), null, 'years out of range');
  assert.equal(validateExtraction({ skills: 'Excel', years: 3, degree: null }), null, 'skills must be an array');
  assert.equal(validateExtraction(null), null);
});

test('AI off: the rule-based result is used', async () => {
  const out = await extractSkills({ raw: RESUME, ai: { apiKey: '', baseUrl: '' } });
  assert.equal(out.source, 'rules');
  assert.ok(out.skills.includes('Excel'));
});

test('AI answer that is not valid falls back to the rules', async () => {
  const out = await extractSkills({ raw: RESUME, ai: AI, fetchImpl: reply('{"skills": [], "years": 3, "degree": null, "extra": 1}') });
  assert.equal(out.source, 'rules');
  assert.match(out.reason, /required form/);
});

test('broken JSON and HTTP errors fall back to the rules', async () => {
  const bad = await extractSkills({ raw: RESUME, ai: AI, fetchImpl: reply('not json at all') });
  assert.equal(bad.source, 'rules');
  const http = await extractSkills({ raw: RESUME, ai: AI, fetchImpl: async () => ({ ok: false, status: 500 }) });
  assert.equal(http.source, 'rules');
});

test('a skill the resume does not contain is dropped', async () => {
  const out = await extractSkills({ raw: RESUME, ai: AI, fetchImpl: reply('{"skills": ["Excel", "Python"], "years": 3, "degree": "MBA"}') });
  assert.equal(out.source, 'ai');
  assert.deepEqual(out.skills, ['Excel']);
  assert.equal(out.dropped, 1);
});

test('a slow provider times out and returns null', async () => {
  const slow = (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
  const out = await askJSON({ baseUrl: 'https://p.test/v1', apiKey: 'k', system: 's', prompt: 'p', timeoutMs: 30, fetchImpl: slow });
  assert.equal(out, null);
});

test('grounding: an added number or skill is rejected, a reworded line is accepted', () => {
  const original = 'Screened about 200 candidates a month.';
  assert.equal(checkRewrite(original, 'Screened about 200 candidates a month for high-volume hiring.').ok, true);
  const bad = checkRewrite(original, 'Screened 200 candidates a month using Python.');
  assert.equal(bad.ok, false);
  assert.ok(bad.problems.includes('Python'));
  assert.equal(checkRewrite(original, 'Screened 300 candidates a month.').ok, false, 'new number');
});

test('score guard: a rewrite may not lower the score', () => {
  assert.equal(scoreGuard(60, 60), true);
  assert.equal(scoreGuard(60, 72), true);
  assert.equal(scoreGuard(60, 58), false);
  assert.equal(scoreGuard(null, 58), false, 'no score, no proof');
});

test('citations: a reason keeps its source line, a reason without one is dropped', () => {
  const lines = ['Used MS Excel to track hiring', 'Skills: Excel, Sourcing'];
  const out = citeReasons([
    { text: 'Excel is listed', term: 'Excel' },
    { text: 'C++ is listed', term: 'C++' },
  ], lines);
  assert.deepEqual(out, [{ text: 'Excel is listed', source: 'Used MS Excel to track hiring' }]);
});

const vec = (pairs) => {
  const m = new Map(pairs);
  return { vec: m, norm: Math.sqrt([...m.values()].reduce((a, w) => a + w * w, 0)) };
};

test('semantic match finds a close phrase and ignores an unrelated one', () => {
  const term = vec([['talent', 1], ['acquisition', 1]]);
  const lines = ['led recruiters for talent', 'built a payroll system'];
  const vectors = [vec([['talent', 1], ['recruiters', 1]]), vec([['payroll', 1]])];
  const hit = bestSemanticMatch(term, lines, vectors, 0.4);
  assert.equal(hit.index, 0);
  assert.equal(bestSemanticMatch(term, lines.slice(1), vectors.slice(1), 0.4), null);
});

test('precision at 5 counts the top five only', () => {
  const ranked = ['a', 'b', 'c', 'd', 'e', 'f'];
  assert.equal(precisionAtK(ranked, new Set(['a', 'c', 'f']), 5), 2 / 5);
  assert.equal(precisionAtK([], new Set(), 5), 0);
});
