// Semantic matching. Embeddings come from the in-browser model (see embed.js). This module only compares them.
// Vectors from the model are unit length, so a dot product equals cosine similarity.

// Starting value only. It must be calibrated on the hand-labelled set before the figure is trusted.
export const SEMANTIC_THRESHOLD = 0.85;

export function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

// skills: skill names still missing after exact matching. lines: resume lines. embed: async (texts) => vectors.
// Returns Map skill -> { line, score } for skills whose closest line reaches the threshold.
export async function semanticSkillMatches({ skills, lines, embed, threshold = SEMANTIC_THRESHOLD }) {
  const out = new Map();
  if (!skills.length || !lines.length) return out;
  const vecs = await embed([...skills, ...lines]);
  const sv = vecs.slice(0, skills.length);
  const lv = vecs.slice(skills.length);
  skills.forEach((skill, i) => {
    let best = null;
    lines.forEach((line, j) => {
      const score = dot(sv[i], lv[j]);
      if (score >= threshold && (!best || score > best.score)) best = { line, score };
    });
    if (best) out.set(skill, best);
  });
  return out;
}

// Sparse-vector version used by the keyword tests: the best line at or above the threshold, or null.
import { cosine } from './match.js';
export function bestSemanticMatch(termVec, lines, vectors, threshold = 0.8) {
  let best = null;
  lines.forEach((line, i) => {
    const score = cosine(termVec, vectors[i]);
    if (score >= threshold && (!best || score > best.score)) best = { line, score, index: i };
  });
  return best;
}

// Share of the top k ranked candidates that a person marked as good fits.
export function precisionAtK(ranked, relevant, k = 5) {
  const top = ranked.slice(0, k);
  if (!top.length) return 0;
  return top.filter((id) => relevant.has(id)).length / k;
}
