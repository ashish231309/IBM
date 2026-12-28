// ATS readiness: a rule-based check of how cleanly a resume can be read by applicant tracking systems.
// It is a readiness check, not a prediction of any specific ATS's ranking. Shown as "ATS readiness".
import { extractResume } from './extract.js';

const CHECKS = [
  { id: 'email', weight: 10, label: 'Email address is present', fix: 'Add a professional email address in the header.' },
  { id: 'phone', weight: 10, label: 'Phone number is present', fix: 'Add a phone number with the country code in the header.' },
  { id: 'experience', weight: 15, label: 'Has an "Experience" heading', fix: 'Use the standard heading "Experience" or "Work experience".' },
  { id: 'education', weight: 10, label: 'Has an "Education" heading', fix: 'Use the standard heading "Education".' },
  { id: 'skills', weight: 10, label: 'Has a "Skills" heading', fix: 'Add a "Skills" section with comma-separated skills.' },
  { id: 'length', weight: 10, label: 'Length suits one or two pages (250 to 900 words)', fix: 'Trim or expand so the resume is about one page for early career, up to two for experienced roles.' },
  { id: 'readable', weight: 10, label: 'Text can be read (no scanned image, no garbled characters)', fix: 'Export as a text-based PDF or DOCX. Scanned images cannot be read by ATS.' },
  { id: 'layout', weight: 10, label: 'Single-column layout (no tables or text boxes)', fix: 'Remove tables, columns and text boxes. Use plain lines.' },
  { id: 'bullets', weight: 5, label: 'Uses plain bullet points', fix: 'Use simple bullets (•, -) for achievements.' },
  { id: 'dates', weight: 10, label: 'Dates use one format', fix: 'Pick one date style, for example "Jan 2021 – Mar 2023", and use it everywhere.' },
];
const TOTAL = CHECKS.reduce((s, c) => s + c.weight, 0);

export function atsReadiness(rawText, { now } = {}) {
  const raw = String(rawText || '');
  const x = extractResume(raw, { now });
  const letters = (raw.match(/[A-Za-z]/g) || []).length;
  const nonSpace = (raw.match(/\S/g) || []).length || 1;
  const symbols = (raw.match(/[\u2600-\u27BF\u{1F300}-\u{1FAFF}★✪✉☎]/gu) || []).length;
  const tableLike = (raw.match(/\||\t/g) || []).length;
  const results = {
    email: x.hasEmail,
    phone: x.hasPhone,
    experience: Boolean(x.sections.experience),
    education: Boolean(x.sections.education),
    skills: Boolean(x.sections.skills),
    length: x.rawWordCount >= 250 && x.rawWordCount <= 900,
    readable: raw.trim().length > 0 && letters / nonSpace > 0.5 && symbols < 10,
    layout: tableLike < 8,
    bullets: x.bullets >= 3,
    dates: x.dateFormats.length <= 1,
  };
  const checks = CHECKS.map((c) => ({ ...c, pass: Boolean(results[c.id]) }));
  const passed = checks.filter((c) => c.pass).reduce((s, c) => s + c.weight, 0);
  return { score: Math.round((passed / TOTAL) * 100), checks, words: x.rawWordCount, years: x.years };
}
