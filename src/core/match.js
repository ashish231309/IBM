// Matching and ranking. Deterministic and explainable: every score is the weighted sum of four
// components, each on a 0 to 1 scale. There is no hidden model. A TF-IDF cosine is the keyword component.
import { tokenize, clamp } from './text.js';
import { sourceLineFor, sourceLines } from './ai-cite.js';

export const DEFAULT_WEIGHTS = { skill: 50, keyword: 20, experience: 20, education: 10 };
const KEYWORD_CEILING = 0.35; // TF-IDF cosine at or above this earns full keyword credit.

function tfidfVectors(docs) {
  const df = new Map();
  const tokenised = docs.map((d) => {
    const counts = new Map();
    for (const t of tokenize(d)) counts.set(t, (counts.get(t) || 0) + 1);
    for (const t of counts.keys()) df.set(t, (df.get(t) || 0) + 1);
    return counts;
  });
  const N = docs.length;
  return tokenised.map((counts) => {
    const vec = new Map();
    let norm = 0;
    for (const [t, c] of counts) {
      const w = (1 + Math.log(c)) * (Math.log((N + 1) / ((df.get(t) || 0) + 1)) + 1);
      vec.set(t, w);
      norm += w * w;
    }
    return { vec, norm: Math.sqrt(norm) || 1 };
  });
}

export function cosine(a, b) {
  let dot = 0;
  const [small, large] = a.vec.size < b.vec.size ? [a, b] : [b, a];
  for (const [t, w] of small.vec) if (large.vec.has(t)) dot += w * large.vec.get(t);
  return dot / (a.norm * b.norm);
}

// jd: { must[], nice[], minYears, degrees[], text, title }
// candidates: [{ id, redacted, years, degrees[], skills[] }]
// semantic (optional): { [candidateId]: Map(skill -> { line, score }) } from meaning matching, run before scoring.
// A skill counts as found only with a source line. Exact matches cite a line; meaning matches cite the closest line.
function citeSkill(skill, lines, sem) {
  const line = sourceLineFor(skill, lines);
  if (line) return { skill, source: line, byMeaning: false };
  const m = sem?.get(skill);
  return m ? { skill, source: m.line, byMeaning: true, score: m.score } : null;
}

export function scoreBatch({ jd, candidates, weights = DEFAULT_WEIGHTS, hardFilter = false, semantic = null }) {
  const w = { ...DEFAULT_WEIGHTS, ...weights };
  const wsum = w.skill + w.keyword + w.experience + w.education || 1;
  const vecs = tfidfVectors([jd.text || '', ...candidates.map((c) => c.redacted || '')]);
  const jdVec = vecs[0];

  const results = candidates.map((c, i) => {
    const lines = sourceLines(c.redacted);
    const sem = semantic ? semantic[c.id] : null;
    const mustCites = jd.must.map((s) => citeSkill(s, lines, sem)).filter(Boolean);
    const niceCites = jd.nice.map((s) => citeSkill(s, lines, sem)).filter(Boolean);
    const mustFound = mustCites.map((x) => x.skill);
    const niceFound = niceCites.map((x) => x.skill);
    const byMeaning = [...mustCites, ...niceCites].filter((x) => x.byMeaning).length;
    const mustMissing = jd.must.filter((s) => !mustFound.includes(s));
    const niceMissing = jd.nice.filter((s) => !niceFound.includes(s));
    const mustRatio = jd.must.length ? mustFound.length / jd.must.length : null;
    const niceRatio = jd.nice.length ? niceFound.length / jd.nice.length : null;

    let skill;
    if (mustRatio === null && niceRatio === null) skill = 0.5; // no skills defined: neutral, flagged in the explanation
    else if (mustRatio === null) skill = niceRatio;
    else skill = niceRatio === null ? mustRatio : mustRatio * 0.8 + niceRatio * 0.2;

    const cos = cosine(jdVec, vecs[i + 1]);
    const keyword = Math.min(1, cos / KEYWORD_CEILING);
    const experience = jd.minYears > 0 ? Math.min(1, (c.years || 0) / jd.minYears) : 1;
    const degreeOk = !jd.degrees?.length || (c.degrees || []).some((d) => jd.degrees.includes(d));
    const education = degreeOk ? 1 : 0.4;

    const raw = (w.skill * skill + w.keyword * keyword + w.experience * experience + w.education * education) / wsum;
    const filtered = hardFilter && mustMissing.length > 0;
    const explanation = explain({ jd, c, mustFound, mustMissing, niceFound, experience, degreeOk, keyword, skill, byMeaning });
    return {
      id: c.id,
      score: clamp(raw * 100),
      filtered,
      breakdown: {
        skill: clamp(skill * 100), keyword: clamp(keyword * 100), experience: clamp(experience * 100), education: clamp(education * 100),
      },
      mustMet: mustFound.length,
      mustTotal: jd.must.length,
      niceMet: niceFound.length,
      niceTotal: jd.nice.length,
      matched: [...mustFound, ...niceFound],
      citations: [...mustCites, ...niceCites],
      missingMust: mustMissing,
      missingNice: niceMissing,
      years: c.years || 0,
      explanation,
    };
  });

  results.sort((a, b) => Number(a.filtered) - Number(b.filtered) || b.score - a.score || b.mustMet - a.mustMet || a.id.localeCompare(b.id));
  return results;
}

function explain({ jd, c, mustFound, mustMissing, niceFound, experience, degreeOk, keyword, skill, byMeaning = 0 }) {
  const out = [];
  if (!jd.must.length && !jd.nice.length) out.push('No skills were set for this job, so the skill score is neutral. Add must-haves to get a useful ranking.');
  else out.push(`Has ${mustFound.length} of ${jd.must.length} must-have skills${mustFound.length ? ': ' + mustFound.slice(0, 6).join(', ') : ''}.`);
  if (mustMissing.length) out.push(`Not found in the resume: ${mustMissing.slice(0, 6).join(', ')}.`);
  if (jd.nice.length) out.push(`Has ${niceFound.length} of ${jd.nice.length} nice-to-have skills.`);
  if (jd.minYears) out.push(`Experience: about ${c.years || 0} years against ${jd.minYears}+ asked for.`);
  if (jd.degrees?.length) out.push(degreeOk ? 'Education: a required degree was found.' : `Education: none of the required degrees (${jd.degrees.join(', ')}) was found.`);
  if (byMeaning) out.push(`${byMeaning} skill${byMeaning > 1 ? 's were' : ' was'} matched by meaning, not exact wording. Check the cited line.`);
  out.push(keyword >= 0.6 ? 'Wording is close to the job description.' : keyword >= 0.3 ? 'Wording partly matches the job description.' : 'Wording differs from the job description.');
  return out;
}
