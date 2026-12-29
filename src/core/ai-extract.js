// AI extraction with validation and fallback. The AI answer is accepted only if it has exactly the
// allowed fields with valid values, and every skill it names appears in the resume text.
// Any failure returns the rule-based result instead.
import { redact, findSkills, skillPresent } from './extract.js';
import { askJSON } from './llm.js';
import { EXTRACT_PROMPT } from './prompts/extract.v1.js';

const FIELDS = ['skills', 'years', 'degree'];

export function validateExtraction(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  if (Object.keys(x).some((k) => !FIELDS.includes(k))) return null;
  const { skills, years, degree } = x;
  if (!Array.isArray(skills) || skills.length > 60) return null;
  if (!skills.every((s) => typeof s === 'string' && s.trim() && s.length <= 40)) return null;
  if (!(years === null || (Number.isInteger(years) && years >= 0 && years <= 50))) return null;
  if (!(degree === null || (typeof degree === 'string' && degree.length <= 80))) return null;
  return { skills: [...new Set(skills.map((s) => s.trim()))], years, degree };
}

// Returns { source: 'ai' | 'rules', skills, years?, degree?, reason? }.
export async function extractSkills({ raw, ai, fetchImpl }) {
  const redacted = redact(raw);
  const rules = findSkills(redacted);
  if (!ai || !ai.apiKey || !ai.baseUrl) return { source: 'rules', skills: rules, reason: 'AI is off' };
  const answer = await askJSON({
    baseUrl: ai.baseUrl, apiKey: ai.apiKey, model: ai.model,
    system: EXTRACT_PROMPT.system, prompt: EXTRACT_PROMPT.build(redacted), fetchImpl,
  });
  const valid = validateExtraction(answer);
  if (!valid) return { source: 'rules', skills: rules, reason: answer ? 'The AI answer did not match the required form' : 'No answer in time' };
  const grounded = valid.skills.filter((s) => skillPresent(redacted, s));
  return { source: 'ai', skills: grounded, years: valid.years, degree: valid.degree, dropped: valid.skills.length - grounded.length };
}
