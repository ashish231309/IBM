// Every reason shown to a recruiter must point at a line of the resume. A reason without a source is dropped.
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function citeReasons(reasons, lines) {
  const out = [];
  for (const r of reasons) {
    if (!r.term) continue;
    const re = new RegExp(`(?<![\\w])${escapeRe(r.term)}(?![\\w])`, 'i');
    const source = lines.find((l) => re.test(l));
    if (source) out.push({ text: r.text, source: source.trim() });
  }
  return out;
}
