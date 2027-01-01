// Turns resume text into structured facts. Redaction runs first, so scoring never sees
// contact details, links, or personal-detail lines (DOB, gender, marital status, etc.).
import { SKILLS } from './skills.js';
import { normalize, termRegex, tokenize } from './text.js';

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE = `(?:(?:${MON})\\.?\\s*,?\\s*\\d{4}|\\d{1,2}\\s*[/-]\\s*\\d{4}|\\d{4})`;
const RANGE_RE = new RegExp(`(${DATE})\\s*(?:-|–|—|to|till)\\s*(${DATE}|present|current|now|till date|ongoing)`, 'gi');
const DEGREES = [
  ['B.Tech / B.E.', /\b(b\.?\s?tech|b\.?\s?e\.?|bachelor of (?:technology|engineering))\b/i],
  ['M.Tech / M.E.', /\b(m\.?\s?tech|m\.?\s?e\.?|master of (?:technology|engineering))\b/i],
  ['MCA', /\bmca\b/i], ['BCA', /\bbca\b/i], ['MBA', /\bmba\b/i],
  ['B.Sc', /\bb\.?\s?sc\.?\b/i], ['M.Sc', /\bm\.?\s?sc\.?\b/i],
  ['B.Com', /\bb\.?\s?com\.?\b/i], ['M.Com', /\bm\.?\s?com\.?\b/i],
  ['PhD', /\b(ph\.?\s?d\.?|doctorate)\b/i], ['Diploma', /\bdiploma\b/i],
];
const HEADINGS = {
  summary: /^(professional )?(summary|profile|objective|about( me)?)\b/i,
  experience: /^(work |professional |relevant )?(experience|employment( history)?|internships?)\b/i,
  education: /^(education|academic( background| qualifications)?|qualifications)\b/i,
  skills: /^(technical |core |key )?skills\b|^(skills|competencies|tools)\b/i,
  projects: /^(projects?|academic projects?|personal projects?)\b/i,
  certifications: /^(certifications?|licen[cs]es?|courses|training)\b/i,
  achievements: /^(achievements?|awards?|honou?rs)\b/i,
};
const PERSONAL = /^\s*(date of birth|dob|gender|sex|marital status|nationality|religion|father'?s name|mother'?s name|blood group|passport)\b.*$/gim;

export function redact(raw) {
  let t = normalize(raw);
  t = t.replace(PERSONAL, '');
  t = t.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]');
  t = t.replace(/\b(?:https?:\/\/|www\.)\S+|\b\S*(?:linkedin|github)\.com\S*/gi, '[link]');
  t = t.replace(/(?:\+?\d[\d\s().-]{8,}\d)/g, (m) => (m.replace(/\D/g, '').length >= 10 ? '[phone]' : m));
  return normalize(t);
}

// Contact details, read once when a resume is added. They are shown and exported; scoring never uses them.
export function contactDetails(raw) {
  const t = normalize(raw);
  const email = (t.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/) || [])[0] || '';
  const phones = [...new Set((t.match(/\+?\d[\d\s().-]{8,}\d/g) || [])
    .map((m) => m.trim()).filter((m) => m.replace(/\D/g, '').length >= 10))];
  const links = [...new Set(t.match(/\b(?:https?:\/\/|www\.)\S+|\b\S*(?:linkedin|github)\.com\S*/gi) || [])];
  return { name: guessName(t), email, phones, links };
}

// Name guess is only used to remove the name from the scored text. It is never displayed in recruiter mode.
export function guessName(raw) {
  const lines = normalize(raw).split('\n').map((l) => l.trim()).filter(Boolean);
  const labelled = lines.find((l) => /^name\s*[:-]/i.test(l));
  if (labelled) return labelled.replace(/^name\s*[:-]\s*/i, '').trim();
  const first = lines[0] || '';
  if (/^[A-Za-z][A-Za-z.' ]{2,40}$/.test(first) && first.split(/\s+/).length >= 2 && first.split(/\s+/).length <= 4 && !/resume|curriculum|vitae|engineer|developer|manager|analyst|designer/i.test(first)) return first;
  return '';
}

function isWholeMatch(re, s) {
  const m = re.exec(s);
  return Boolean(m) && m[0].length === s.length;
}

export function splitSections(text) {
  const sections = { header: [] };
  let current = 'header';
  for (const line of normalize(text).split('\n')) {
    const inline = line.match(/^\s*(technical |core |key )?(skills|tools|competencies)\s*:\s*(.*)$/i);
    if (inline) {
      current = 'skills';
      sections.skills = sections.skills || [];
      sections.skills.push(inline[3]);
      continue;
    }
    const clean = line.replace(/[:\-–—\s]+$/, '').trim();
    // A heading is the whole line (optionally ending in a colon), never a phrase inside a sentence.
    const key = clean.length > 0 && clean.length <= 40 ? Object.keys(HEADINGS).find((k) => isWholeMatch(HEADINGS[k], clean)) : undefined;
    if (key) {
      current = key;
      sections[key] = sections[key] || [];
      continue;
    }
    (sections[current] = sections[current] || []).push(line);
  }
  for (const k of Object.keys(sections)) sections[k] = sections[k].join('\n').trim();
  return sections;
}

// Years of experience = union of date ranges (overlapping jobs are not double counted).
export function estimateYears(text, now = new Date()) {
  const nowM = now.getFullYear() * 12 + now.getMonth() + 1;
  const parse = (s) => {
    const v = s.trim().toLowerCase();
    if (/present|current|now|till date|ongoing/.test(v)) return nowM;
    let m = v.match(new RegExp(`(${MON})\\.?\\s*,?\\s*(\\d{4})`));
    if (m) return Number(m[2]) * 12 + MONTHS[m[1].slice(0, 3)];
    m = v.match(/(\d{1,2})\s*[/-]\s*(\d{4})/);
    if (m) return Number(m[2]) * 12 + Number(m[1]);
    m = v.match(/(\d{4})/);
    if (m) return Number(m[1]) * 12 + 6;
    return null;
  };
  const spans = [];
  for (const m of normalize(text).matchAll(RANGE_RE)) {
    const a = parse(m[1]);
    const b = parse(m[2]);
    if (a && b && b >= a && b <= nowM + 1 && nowM - a < 12 * 60) spans.push([a, b]);
  }
  spans.sort((x, y) => x[0] - y[0]);
  let total = 0;
  let cur = null;
  for (const [a, b] of spans) {
    if (!cur) cur = [a, b];
    else if (a <= cur[1]) cur[1] = Math.max(cur[1], b);
    else { total += cur[1] - cur[0] + 1; cur = [a, b]; } // +1: both start and end months count
  }
  if (cur) total += cur[1] - cur[0] + 1;
  return Math.round((total / 12) * 10) / 10;
}

export function findDegrees(text) {
  return DEGREES.filter(([, re]) => re.test(text)).map(([name]) => name);
}

export function findCgpa(text) {
  const m = normalize(text).match(/cgpa\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)(?:\s*\/\s*(10|4))?/i)
    || normalize(text).match(/(\d{1}\.\d{1,2})\s*\/\s*(10|4)\b/);
  if (!m) return null;
  return { value: Number(m[1]), scale: Number(m[2] || 10) };
}

// Skills found in text. Returns canonical names, in dictionary order.
export function findSkills(text, extra = []) {
  const found = [];
  for (const [canon, ...aliases] of SKILLS) {
    const terms = [canon, ...aliases];
    if (terms.some((t) => termRegex(t).test(text))) found.push(canon);
  }
  for (const term of extra) if (term && termRegex(term).test(text) && !found.includes(term)) found.push(term);
  return found;
}

export function skillPresent(redactedText, skill) {
  const entry = SKILLS.find(([c]) => c.toLowerCase() === String(skill).toLowerCase());
  const terms = entry ? [entry[0], ...entry.slice(1)] : [skill];
  return terms.some((t) => termRegex(t).test(redactedText));
}

// Full extraction used by both modes. Pass the raw resume; the scored text is always the redacted one.
export function extractResume(raw, { now } = {}) {
  const original = normalize(raw);
  const name = guessName(original);
  const scored = name ? redact(original).replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[name]') : redact(original);
  const sections = splitSections(scored);
  const lines = scored.split('\n');
  const bullets = lines.filter((l) => /^\s*([•\-*▪●]|\d+[.)])\s+/.test(l)).length;
  const dateFormats = new Set();
  for (const m of scored.matchAll(RANGE_RE)) {
    dateFormats.add(/[a-z]/i.test(m[1]) ? 'month-year' : /\d{1,2}\s*[/-]/.test(m[1]) ? 'numeric' : 'year');
  }
  return {
    redacted: scored,
    words: tokenize(scored).length,
    rawWordCount: scored.split(/\s+/).filter(Boolean).length,
    skills: findSkills(scored),
    years: estimateYears(scored, now),
    degrees: findDegrees(scored),
    cgpa: findCgpa(scored),
    sections,
    bullets,
    dateFormats: [...dateFormats],
    hasEmail: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.test(original),
    hasPhone: (original.match(/\+?\d[\d\s().-]{8,}\d/g) || []).some((m) => m.replace(/\D/g, '').length >= 10),
    nameGuess: name,
  };
}
