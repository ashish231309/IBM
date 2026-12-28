// Rule-based suggestions for both modes. No model, no network. Deliberately avoids penalising career gaps.
import { extractResume, skillPresent } from './extract.js';
import { effectiveSkills } from './jd.js';

const WEAK_STARTS = /^\s*[•\-*]?\s*(responsible for|worked on|helped (with|to)|assisted (with|in)|involved in|duties included)\b/i;

// Tips for a candidate's own resume. jd is optional; when present, missing must-haves are suggested as
// "only if you have used it" items, never as claims.
export function candidateTips(rawResume, jd) {
  const x = extractResume(rawResume);
  const tips = [];
  if (!x.sections.summary) tips.push({ text: 'Add a two-line summary at the top that names the role you want.', source: 'rule' });
  const expLines = (x.sections.experience || '').split('\n');
  const numbers = expLines.filter((l) => /\d/.test(l)).length;
  if (expLines.length && numbers < 2) tips.push({ text: 'Add numbers to two or three achievements, such as team size, percentage or time saved.', source: 'rule' });
  const weak = expLines.filter((l) => WEAK_STARTS.test(l)).length;
  if (weak) tips.push({ text: 'Start bullets with an action verb (for example "Built", "Reduced", "Led") instead of "Responsible for".', source: 'rule' });
  if (x.bullets < 3 && expLines.length) tips.push({ text: 'Break your experience into 3 to 5 short bullets per role.', source: 'rule' });
  if (!x.skills.length) tips.push({ text: 'Add a Skills section that lists the tools you use every day.', source: 'rule' });
  if (jd) {
    const eff = effectiveSkills(jd.analysis ? jd : { analysis: jd });
    for (const s of eff.must.filter((s) => !skillPresent(x.redacted, s)).slice(0, 4)) {
      tips.push({ text: `The job asks for ${s}. If you have used it, add it with one example. If not, leave it out.`, source: 'rule' });
    }
  }
  return tips;
}

// Interview questions for a candidate against a job. Rule-based, built from matched and missing skills.
export function interviewQuestions(jd, candidate) {
  const eff = effectiveSkills(jd.analysis ? jd : { analysis: jd });
  const qs = [];
  for (const s of (candidate.missingMust || []).slice(0, 3)) {
    qs.push(`The role lists ${s}. Can you tell me about a time you learned it quickly, or how you would get up to speed?`);
  }
  for (const s of (candidate.matched || []).slice(0, 3)) {
    qs.push(`Walk me through a recent project where you used ${s}. What was your part, and what changed because of it?`);
  }
  if (eff.minYears) qs.push(`The role asks for ${eff.minYears}+ years. Which part of your experience is the closest match, and why?`);
  qs.push('Describe a time you disagreed with a teammate about approach. How did you resolve it?');
  return qs.slice(0, 6);
}

// Candidate-side interview prompts from the candidate's own resume and a target job.
export function practiceQuestions(jdAnalysis) {
  const eff = effectiveSkills({ analysis: jdAnalysis });
  return [...eff.must.slice(0, 3).map((s) => `How would you explain ${s} to someone who has never used it?`),
    'What is one result from your last role that you are most proud of, and how did you measure it?'];
}
