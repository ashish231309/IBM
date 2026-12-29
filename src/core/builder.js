// One-page resume builder. Guardrails:
//  1. Only facts the user typed or imported are used. Nothing is invented.
//  2. Job-description keywords the resume lacks are offered one by one as questions ("Have you used X?").
//     Accepting adds the skill. Rejecting drops it. Nothing is added silently.
//  3. Output is a single column of plain text, so PDF and DOCX read the same way in ATS.
import { extractResume, skillPresent } from './extract.js';
import { effectiveSkills } from './jd.js';

export function emptyProfile() {
  // The include flags decide what the download contains. Text is never deleted when a flag is off.
  return {
    name: '', email: '', phone: '', location: '', headline: '', summary: '', skills: [], experience: [], education: [], certifications: [],
    includeSummary: true, includeSkills: true, includeCerts: true,
  };
}

// Build a starting profile from an existing resume. Everything is copied, nothing is rewritten.
export function importResume(raw) {
  const p = emptyProfile();
  const x = extractResume(raw);
  const original = String(raw || '');
  const email = original.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/);
  const phone = original.match(/\+?\d[\d\s().-]{8,}\d/);
  p.name = x.nameGuess || '';
  p.email = email ? email[0] : '';
  p.phone = phone ? phone[0].trim() : '';
  p.summary = (x.sections.summary || '').replace(/\s+/g, ' ').trim();
  p.skills = (x.sections.skills || '').split(/[,•|\n;]/).map((s) => s.replace(/^[-*\s]+/, '').trim()).filter((s) => s && s.length < 40);
  let role = null;
  for (const line of (x.sections.experience || '').split('\n').map((l) => l.trim()).filter(Boolean)) {
    if (/^([•\-*▪●]|\d+[.)])\s+/.test(line)) {
      if (!role) { role = { title: '', company: '', dates: '', bullets: [] }; p.experience.push(role); }
      role.bullets.push(line.replace(/^([•\-*▪●]|\d+[.)])\s+/, ''));
    } else {
      role = { title: line, company: '', dates: '', bullets: [] };
      p.experience.push(role);
    }
  }
  for (const line of (x.sections.education || '').split('\n').map((l) => l.trim()).filter(Boolean)) {
    p.education.push({ degree: line, school: '', year: '' });
  }
  return p;
}

// Suggestions from the job description. Each one is a question, not an edit.
export function jdSuggestions(profile, jdAnalysis) {
  if (!jdAnalysis) return [];
  const eff = effectiveSkills({ analysis: jdAnalysis });
  const text = [profile.summary, ...profile.experience.flatMap((e) => [e.title, ...e.bullets]), ...profile.skills].join('\n');
  return [...eff.must, ...eff.nice]
    .filter((s) => !skillPresent(text, s))
    .map((s) => ({ id: `skill:${s}`, skill: s, question: `The job asks for ${s}. Have you used it? Add it only if yes.` }));
}

// Single-column lines used by both PDF and DOCX renderers.
export function toLines(p) {
  const out = [];
  if (p.name) out.push({ t: 'name', text: p.name });
  const contact = [p.email, p.phone, p.location].filter(Boolean).join('  |  ');
  if (contact) out.push({ t: 'contact', text: contact });
  if (p.headline) out.push({ t: 'p', text: p.headline });
  if (p.summary && p.includeSummary !== false) { out.push({ t: 'h', text: 'SUMMARY' }); out.push({ t: 'p', text: p.summary }); }
  if (p.skills.length && p.includeSkills !== false) { out.push({ t: 'h', text: 'SKILLS' }); out.push({ t: 'p', text: p.skills.join(', ') }); }
  const roles = p.experience.filter((e) => e.include !== false);
  if (roles.length) {
    out.push({ t: 'h', text: 'EXPERIENCE' });
    for (const e of roles) {
      const head = [e.title, e.company].filter(Boolean).join(', ');
      if (head || e.dates) out.push({ t: 'role', text: [head, e.dates].filter(Boolean).join('  ·  ') });
      for (const b of e.bullets) if (b.trim()) out.push({ t: 'bullet', text: b.trim() });
    }
  }
  const schools = p.education.filter((e) => e.include !== false);
  if (schools.length) {
    out.push({ t: 'h', text: 'EDUCATION' });
    for (const e of schools) out.push({ t: 'role', text: [e.degree, e.school, e.year].filter(Boolean).join(', ') });
  }
  if (p.certifications.length && p.includeCerts !== false) { out.push({ t: 'h', text: 'CERTIFICATIONS' }); out.push({ t: 'p', text: p.certifications.join(', ') }); }
  return out;
}

export function checkProfile(p) {
  const warnings = [];
  if (!p.name) warnings.push('Add your name.');
  if (!p.email && !p.phone) warnings.push('Add an email or phone number.');
  if (!p.summary) warnings.push('A two-line summary helps recruiters see your focus.');
  if (!p.skills.length) warnings.push('Add at least five skills you have used.');
  const words = toLines(p).map((l) => l.text).join(' ').split(/\s+/).filter(Boolean).length;
  if (words > 650) warnings.push('This is long for one page. Shorten older roles to fit.');
  return { warnings, words };
}
