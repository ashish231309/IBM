// Semantic matching. Embeddings are produced elsewhere (the in-browser model); this module only compares them.
import { cosine } from './match.js';

// vectors[i] belongs to lines[i]. Returns the best line at or above the threshold, or null.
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
