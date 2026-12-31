// Citations. A skill shown to a recruiter must point at the resume line it was found in.
// A skill with no source line is not shown as matched.
import { skillPresent } from './extract.js';

export function sourceLineFor(skill, lines) {
  return lines.find((l) => skillPresent(l, skill)) || null;
}

// Resume text as a list of non-empty lines, trimmed.
export function sourceLines(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
}
