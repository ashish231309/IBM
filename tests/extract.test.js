import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractResume, redact, estimateYears, findDegrees, contactDetails } from '../src/core/extract.js';

const NOW = new Date('2026-12-27T00:00:00Z');

test('redaction removes email, phone, links and personal-detail lines', () => {
  const raw = 'Priya Sharma\npriya.sharma@example.com | +91 98765 43210\nlinkedin.com/in/priya\nDate of birth: 01 Jan 1995\nSkills: Excel';
  const out = redact(raw);
  assert.ok(!out.includes('priya.sharma@example.com'));
  assert.ok(!out.includes('98765'));
  assert.ok(!out.includes('linkedin'));
  assert.ok(!/Date of birth/i.test(out));
  assert.ok(out.includes('[email]') && out.includes('[phone]'));
});

test('the detected name is removed from the scored text', () => {
  const x = extractResume('Priya Sharma\nRecruiter with Excel skills', { now: NOW });
  assert.equal(x.nameGuess, 'Priya Sharma');
  assert.ok(!x.redacted.includes('Priya'));
  assert.ok(x.redacted.includes('[name]'));
});

test('years are the union of date ranges, so overlaps are not double counted', () => {
  const text = 'Jan 2020 - Dec 2021\nFeb 2021 - Dec 2022';
  assert.equal(estimateYears(text, NOW), 3);
  assert.equal(estimateYears('Jan 2021 - Present', NOW), 6);
});

test('degrees common in Indian resumes are found', () => {
  assert.deepEqual(findDegrees('B.Tech in CSE, MCA 2019'), ['B.Tech / B.E.', 'MCA']);
  assert.ok(findDegrees('MBA (HR)').includes('MBA'));
});

test('section headings are detected only when the whole line is a heading', () => {
  const x = extractResume('Ravi Kumar\nExperience\nBuilt pipelines\nWork with Experience of Python\nEducation\nMCA 2019', { now: NOW });
  assert.ok(x.sections.experience.includes('Built pipelines'));
  assert.ok(x.sections.experience.includes('Work with Experience of Python'));
  assert.ok(x.sections.education.includes('MCA 2019'));
});

test('inline Skills line is captured as the skills section', () => {
  const x = extractResume('Name Here\nSkills: Excel, Python\nEducation\nMBA 2019', { now: NOW });
  assert.equal(x.sections.skills, 'Excel, Python');
  assert.ok(x.skills.includes('Python'));
});

test('contactDetails reads name, email, phone and links from the original text', () => {
  const raw = 'Asha Verma\nasha@example.com | +91 90000 11111\nlinkedin.com/in/asha-verma\nSkills: Excel';
  const d = contactDetails(raw);
  assert.equal(d.name, 'Asha Verma');
  assert.equal(d.email, 'asha@example.com');
  assert.deepEqual(d.phones, ['+91 90000 11111']);
  assert.equal(d.links.length, 1);
  assert.match(d.links[0], /linkedin\.com\/in\/asha-verma/);
});

test('contactDetails returns empty values when nothing is present', () => {
  const d = contactDetails('Skills: Excel, Python');
  assert.equal(d.email, '');
  assert.deepEqual(d.phones, []);
  assert.deepEqual(d.links, []);
});
