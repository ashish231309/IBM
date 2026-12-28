// Text helpers shared by the scorer, the extractor and the builder.
const STOP = new Set(('a an and are as at be by for from has have in is it its of on or that the this to was were will with you your we our they their i he she his her him them not but if into about over than can such also who which while all any each per via etc using use used work worked working role team years year experience skills skill ability including etc').split(' '));

export function normalize(text) {
  return String(text || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#./\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^[./-]+|[./-]+$/g, ''))
    .filter((t) => t.length > 1 && !STOP.has(t) && !/^\d+$/.test(t));
}

export function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Word-boundary regex that also works for terms such as "C++", "C#", ".NET" and "Node.js".
export function termRegex(term) {
  return new RegExp(`(?<![a-z0-9+#])${escapeRegex(term.toLowerCase())}(?![a-z0-9+#])`, 'i');
}

export function clamp(n, lo = 0, hi = 100) {
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}
