#!/usr/bin/env node
// Compares rule-based and AI skill extraction on hand-labelled resumes.
// Usage: node scripts/eval-extraction.mjs [folder]   (default: eval/labelled)
// The AI run needs SHORTGRAIN_AI_URL and SHORTGRAIN_AI_KEY (optional SHORTGRAIN_AI_MODEL).
// Without them only the rule-based method is scored.
import fs from 'node:fs';
import path from 'node:path';
import { redact, findSkills } from '../src/core/extract.js';
import { extractSkills } from '../src/core/ai-extract.js';
import { EXTRACT_PROMPT } from '../src/core/prompts/extract.v1.js';

const dir = process.argv[2] || 'eval/labelled';
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
if (!files.length) {
  console.log(`No hand-labelled resumes in ${dir}. See eval/README.md for the format. Nothing scored.`);
  process.exit(0);
}
// Each file is an array of { id, text, skills } where skills is the hand-written list of true skills.
const cases = files.flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const canon = (s) => (findSkills(s)[0] || s).toLowerCase();

function tally(pred, gold) {
  const g = new Set(gold.map(canon));
  const p = new Set(pred.map(canon));
  let tp = 0;
  for (const x of p) if (g.has(x)) tp += 1;
  return { tp, fp: p.size - tp, fn: g.size - tp };
}

async function run(method) {
  const tot = { tp: 0, fp: 0, fn: 0, fallbacks: 0 };
  for (const c of cases) {
    let pred;
    if (method === 'rules') {
      pred = findSkills(redact(c.text));
    } else {
      const out = await extractSkills({
        raw: c.text,
        ai: { baseUrl: process.env.SHORTGRAIN_AI_URL, apiKey: process.env.SHORTGRAIN_AI_KEY, model: process.env.SHORTGRAIN_AI_MODEL },
        fetchImpl: globalThis.fetch,
      });
      pred = out.skills;
      if (out.source !== 'ai') tot.fallbacks += 1;
    }
    const t = tally(pred, c.skills);
    tot.tp += t.tp; tot.fp += t.fp; tot.fn += t.fn;
  }
  return tot;
}

const rows = [['rules', await run('rules')]];
if (process.env.SHORTGRAIN_AI_URL && process.env.SHORTGRAIN_AI_KEY) rows.push(['ai', await run('ai')]);
const pct = (a, b) => (a + b === 0 ? 'n/a' : `${Math.round((100 * a) / (a + b))}%`);

console.log(`Prompt ${EXTRACT_PROMPT.version} · ${cases.length} hand-labelled resumes`);
console.log('method   precision  recall  mistakes  AI fell back to rules');
for (const [name, t] of rows) {
  console.log(`${name.padEnd(8)} ${pct(t.tp, t.fp).padEnd(10)} ${pct(t.tp, t.fn).padEnd(7)} ${String(t.fp + t.fn).padEnd(9)} ${name === 'ai' ? t.fallbacks : '-'}`);
}
