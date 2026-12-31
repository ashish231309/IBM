// Runs meaning matching for a batch: only skills the keyword check missed, only lines of at least three words.
import { loadEmbedder } from './embed.js';
import { semanticSkillMatches } from './ai-semantic.js';
import { sourceLines, sourceLineFor } from './ai-cite.js';

const usable = (l) => l.split(/\s+/).length >= 3 && l.length <= 300;

// Returns { [candidateId]: Map(skill -> { line, score }) }. Throws if the model cannot load.
export async function meaningMatches({ jd, candidates, onStatus }) {
  const embed = await loadEmbedder(onStatus);
  const skills = [...new Set([...jd.must, ...jd.nice])];
  const out = {};
  for (const c of candidates) {
    const all = sourceLines(c.redacted);
    const missing = skills.filter((s) => !sourceLineFor(s, all));
    const lines = all.filter(usable).slice(0, 120);
    out[c.id] = await semanticSkillMatches({ skills: missing, lines, embed });
  }
  return out;
}
