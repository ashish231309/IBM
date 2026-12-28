// Job description analysis: title, must-have vs nice-to-have skills, minimum years, required degree.
// Recruiters can edit the chips. Edits are stored as add/remove lists on top of the automatic result.
import { findSkills, findDegrees } from './extract.js';
import { normalize } from './text.js';

const MUST_HEAD = /^(required|requirements?|must[- ]have|minimum( qualifications?)?|qualifications?|essential|what you (bring|need|have)|skills required|key skills)\b/i;
const NICE_HEAD = /^(preferred|nice[- ]to[- ]have|good to have|bonus|desirable|plus|optional|advantageous)\b/i;
const MAX_UNLABELLED_MUST = 8;

export function analyzeJD(text) {
  const clean = normalize(text);
  const lines = clean.split('\n');
  const title = (lines.find((l) => l.trim().length > 2) || 'Untitled role').trim().slice(0, 80);
  let section = 'none';
  const mustLines = [];
  const niceLines = [];
  let hasMustHeader = false;
  let hasNiceHeader = false;
  for (const raw of lines) {
    const line = raw.trim().replace(/[:\-–—]+$/, '');
    if (line && line.length <= 40) {
      if (MUST_HEAD.test(line)) { section = 'must'; hasMustHeader = true; continue; }
      if (NICE_HEAD.test(line)) { section = 'nice'; hasNiceHeader = true; continue; }
      if (/^[A-Z][A-Za-z ]{2,30}:?$/.test(raw.trim()) && raw.trim() === raw.trim().toUpperCase()) { section = 'other'; continue; }
    }
    if (/nice[- ]to[- ]have|preferred|good to have|bonus/i.test(raw)) (niceLines).push(raw);
    else if (section === 'nice') niceLines.push(raw);
    else if (section === 'must') mustLines.push(raw);
    else if (section === 'other') mustLines.push(raw);
    else mustLines.push(raw);
  }
  const mustSkills = findSkills(mustLines.join('\n'));
  const niceSkills = findSkills(niceLines.join('\n')).filter((s) => !mustSkills.includes(s));
  let must = mustSkills;
  let nice = niceSkills;
  if (!hasMustHeader && !hasNiceHeader) {
    // No labelled sections: the first few skills become must-haves. The recruiter can edit them.
    const all = findSkills(clean);
    must = all.slice(0, MAX_UNLABELLED_MUST);
    nice = all.slice(MAX_UNLABELLED_MUST);
  }
  const yearMatches = [...clean.matchAll(/(\d{1,2})\s*\+?\s*(?:years|yrs)\b/gi)].map((m) => Number(m[1]));
  const minYears = yearMatches.length ? Math.min(...yearMatches.filter((n) => n <= 30), 99) : 0;
  const degreeLine = lines.filter((l) => /degree|bachelor|master|graduate|b\.?tech|mca|mba|qualification/i.test(l)).join('\n');
  const degrees = degreeLine ? findDegrees(degreeLine) : [];
  return { title, text: clean, must, nice, minYears: minYears === 99 ? 0 : minYears, degrees, hasSections: hasMustHeader || hasNiceHeader };
}

// Effective skill lists after recruiter edits.
export function effectiveSkills(jd) {
  const edits = jd.edits || { addMust: [], addNice: [], remove: [] };
  const removed = new Set(edits.remove || []);
  const must = [...new Set([...(jd.analysis?.must || []), ...(edits.addMust || [])])].filter((s) => !removed.has(s));
  const nice = [...new Set([...(jd.analysis?.nice || []), ...(edits.addNice || [])])].filter((s) => !removed.has(s) && !must.includes(s));
  return { must, nice, minYears: jd.analysis?.minYears || 0, degrees: jd.analysis?.degrees || [], title: jd.analysis?.title || jd.title || 'Untitled role', text: jd.analysis?.text || jd.text || '' };
}
