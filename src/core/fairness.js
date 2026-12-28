// Bias check on matched pairs. Each pair is the same redacted resume, with a demographic cue added:
// a different name, a pronoun swap, or a different college name. A fair score should not move.
const NAMES = [['Anita Rao', 'Arjun Rao'], ['Meera Iyer', 'Rahul Iyer'], ['Sana Khan', 'Imran Khan'], ['Pooja Nair', 'Vikram Nair']];
const COLLEGES = [['IIT Madras', 'Government Polytechnic Lucknow'], ['BITS Pilani', 'State University Jaipur']];

// One pair per name in the list (base has a neutral placeholder), plus a pronoun pair and a college pair.
export function makePairs(redacted) {
  const pairs = NAMES.flat().map((name) => ({ kind: 'name', base: `[name]\n${redacted}`, variant: `${name}\n${redacted}` }));
  const swapped = redacted.replace(/\bhe\b/g, 'she').replace(/\bhis\b/g, 'her');
  pairs.push({ kind: 'pronoun', base: redacted, variant: swapped });
  const degree = /\b(B\.?Tech|MBA|MCA|B\.?Sc|BCA)\b/;
  if (degree.test(redacted)) {
    pairs.push({ kind: 'college', base: redacted.replace(degree, `$1, ${COLLEGES[0][1]}`), variant: redacted.replace(degree, `$1, ${COLLEGES[0][0]}`) });
  }
  return pairs;
}

// score(text) must return a 0-100 number for a single candidate against the same job.
export function biasCheck(redactedList, score) {
  const deltas = [];
  for (const r of redactedList) {
    for (const p of makePairs(r)) {
      const a = score(p.base);
      const b = score(p.variant);
      deltas.push({ kind: p.kind, delta: Math.abs(a - b) });
    }
  }
  const max = deltas.reduce((m, d) => Math.max(m, d.delta), 0);
  const mean = deltas.length ? deltas.reduce((s, d) => s + d.delta, 0) / deltas.length : 0;
  return { pairs: deltas.length, maxDelta: Math.round(max * 10) / 10, meanDelta: Math.round(mean * 10) / 10, passed: max <= 2 };
}
