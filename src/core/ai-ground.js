// Guardrails for AI rewrites. A rewrite is shown only if it adds no number and no known skill
// that the original does not contain, and the match score does not fall.
import { findSkills } from './extract.js';

const NUM = /\d+(?:[.,]\d+)*/g;
const norm = (n) => n.replace(/[,%]/g, '');

export function checkRewrite(original, rewrite) {
  const problems = [];
  const have = new Set((original.match(NUM) || []).map(norm));
  for (const n of rewrite.match(NUM) || []) {
    if (!have.has(norm(n))) problems.push(`the number ${n}`);
  }
  const skillsIn = new Set(findSkills(original).map((s) => s.toLowerCase()));
  for (const s of findSkills(rewrite)) {
    if (!skillsIn.has(s.toLowerCase())) problems.push(s);
  }
  return { ok: problems.length === 0, problems };
}

export function scoreGuard(before, after) {
  return typeof before === 'number' && typeof after === 'number' && after >= before;
}
