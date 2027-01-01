// Recruiter mode: job editor, batch upload, ranking, detail, comparison, export, bias check.
import * as S from '../state.js';
import { render } from '../app.js';
import { register, ui } from '../registry.js';
import { esc, scoreBadge, scoreClass, candidateLabel, toast, download, csvCell, confirmDialog } from '../ui/dom.js';
import { analyzeJD, effectiveSkills } from '../core/jd.js';
import { extractResume, findSkills, findDegrees, contactDetails } from '../core/extract.js';
import { scoreBatch, DEFAULT_WEIGHTS } from '../core/match.js';
import { biasCheck } from '../core/fairness.js';
import { interviewQuestions } from '../core/advice.js';
import { fileToText, MAX_BYTES } from '../ingest.js';

const activeJob = (s) => s.jobs.find((j) => j.id === s.activeJobId) || null;
const chip = (t, cls = '') => `<span class="chip ${cls}">${esc(t)}</span>`;

// Blind labels (Candidate A, B, ...). Used as the row key in exports.
function blindLabelsFor(s) {
  const map = new Map();
  s.candidates.forEach((c, i) => map.set(c.id, candidateLabel(i)));
  return map;
}

// What a recruiter sees: the name when blind mode is off, otherwise the blind label.
function labelsFor(s) {
  const blind = blindLabelsFor(s);
  const map = new Map();
  for (const c of s.candidates) map.set(c.id, s.settings.blindMode ? blind.get(c.id) : (c.name || blind.get(c.id)));
  return map;
}

function visible(res, labels) {
  return res.filter((r) => r.score >= ui.minScore
    && (!ui.mustOnly || r.mustTotal === 0 || r.mustMet === r.mustTotal)
    && (!ui.query || [...r.matched, ...r.missingMust].some((x) => x.toLowerCase().includes(ui.query.toLowerCase()))));
}

export function recruiterHome(m, ctx) {
  const s = ctx.S;
  const res = ctx.rankings();
  const job = activeJob(s);
  const eff = job ? effectiveSkills(job) : null;
  const labels = labelsFor(s);
  const byId = new Map(s.candidates.map((c) => [c.id, c]));
  const blind = s.settings.blindMode;
  const all = res || [];
  const shown = visible(all, labels);
  const avg = all.length ? Math.round(all.reduce((a, r) => a + r.score, 0) / all.length) : null;
  const strong = all.filter((r) => r.score >= 70).length;
  const review = all.filter((r) => r.score < 50).length;

  const skillBlock = (kind, list, title) => `<h3>${title} <span class="hint">(${list.length})</span></h3>
    <div class="chips">${list.map((x) => `<span class="chip ${kind === 'must' ? 'must' : 'nice'}">${esc(x)}<button class="x" data-action="removeSkill" data-kind="${kind}" data-skill="${esc(x)}" aria-label="Remove ${esc(x)}">×</button></span>`).join('') || '<span class="hint">None yet</span>'}</div>
    <div class="row gap"><input id="add-${kind}" placeholder="Add a ${kind === 'must' ? 'must-have' : 'nice-to-have'}" aria-label="Add a ${kind === 'must' ? 'must-have' : 'nice-to-have'} skill"><button class="btn small" data-action="addSkill" data-kind="${kind}">Add</button></div>`;

  const jobCard = `<section class="card stack" aria-labelledby="job-h">
    <h2 id="job-h">Job</h2>
    <label>Job title<input id="job-title" value="${esc(job?.title || '')}" placeholder="e.g. Senior Recruiter"></label>
    <label>Job description<textarea id="job-text" rows="7" placeholder="Paste the job description here">${esc(job?.text || '')}</textarea></label>
    <div><button class="btn primary" data-action="analyseJob">Analyse job</button></div>
    ${job ? `${skillBlock('must', eff.must, 'Must-haves')}${skillBlock('nice', eff.nice, 'Nice to have')}
      <p class="hint">Minimum experience: ${eff.minYears ? `${eff.minYears} years` : 'not stated'}. Degree: ${eff.degrees.length ? esc(eff.degrees.join(' or ')) : 'not stated'}.</p>`
      : '<p class="hint">Paste a job description and analyse it. You can then edit the must-haves and nice-to-haves.</p>'}
  </section>`;

  const uploadCard = `<section class="card lime stack" aria-labelledby="up-h">
    <h2 id="up-h">Resumes</h2>
    <label class="drop"><input class="sr" type="file" multiple accept=".txt,.pdf,.docx" data-change="upload"><span class="drop-title">Choose resumes</span><small>TXT, PDF or DOCX. Up to 100 files at once. Scoring happens on this device.</small></label>
    <p>${s.candidates.length} resume${s.candidates.length === 1 ? '' : 's'} loaded.</p>
    ${s.candidates.length ? '<div><button class="btn small danger" data-action="clearCandidates">Remove all resumes</button></div>' : ''}
  </section>`;

  const customise = ui.customise ? `<section class="card stack" aria-labelledby="cu-h">
    <div class="row between"><h2 id="cu-h">Customise scoring</h2><button class="btn small" data-action="toggleCustomise">Close</button></div>
    <p class="hint">Weights are relative. Each component is 0 to 100, and the fit score is their weighted average.</p>
    <div class="weights">${[['skill', 'Skills'], ['keyword', 'Wording'], ['experience', 'Experience'], ['education', 'Education']].map(([k, l]) => `
      <label>${l}: <output>${s.settings.weights[k]}</output><input type="range" min="0" max="100" value="${s.settings.weights[k]}" data-input="weight" data-change="weight" data-key="${k}"></label>`).join('')}</div>
    <label class="check"><input type="checkbox" data-change="hardFilter" ${s.settings.hardFilter ? 'checked' : ''}> Hard filter: move resumes that miss a must-have to the bottom</label>
    <div><button class="btn small" data-action="resetWeights">Reset to defaults</button></div>
  </section>` : '';

  const rows = shown.map((r) => {
    const c = byId.get(r.id);
    const label = blindLabelsFor(s).get(r.id);
    const shown = labels.get(r.id);
    return `<tr>
      <td><input type="checkbox" data-action="toggleSelect" data-id="${r.id}" ${ui.selected.has(r.id) ? 'checked' : ''} aria-label="Select ${esc(label)} for comparison"></td>
      <td>${blind ? `<strong>${esc(label)}</strong>` : `<strong>${esc(shown)}</strong><br><small>${esc(label)} · ${esc(c.filename)}</small>`}</td>
      <td>${scoreBadge(r.score)}${r.filtered ? '<br><small>Filtered: missing a must-have</small>' : ''}</td>
      <td>${r.mustTotal ? `${r.mustMet} of ${r.mustTotal}` : '–'}</td>
      <td>${r.matched.slice(0, 3).map((x) => chip(x)).join(' ') || '<span class="hint">None</span>'}</td>
      <td><a class="btn small" href="#/recruiter/candidate/${r.id}">View</a></td>
    </tr>`;
  }).join('');

  let body;
  if (!job) body = '<p class="empty">Start by analysing a job on the left.</p>';
  else if (!s.candidates.length) body = '<p class="empty">Upload resumes on the left to see the ranking.</p>';
  else if (!res) body = '<p class="empty" role="status">Scoring on this device…</p>';
  else if (!shown.length) body = '<p class="empty">No resumes match these filters.</p>';
  else body = `<div class="table-wrap"><table class="rank"><caption class="sr">Ranking, highest fit first</caption>
      <thead><tr><th scope="col">Select</th><th scope="col">Candidate</th><th scope="col">Fit</th><th scope="col">Must-haves met</th><th scope="col">Top matches</th><th scope="col"><span class="sr">Open</span></th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;

  const bias = ui.bias ? `<section class="card stack" aria-live="polite">
    <h2>Bias check</h2>
    <p>We added name, pronoun and college changes to ${ui.bias.pairs} resume pairs. The largest score change was ${ui.bias.maxDelta} points (average ${ui.bias.meanDelta}). ${ui.bias.passed ? 'That is within the 2-point target.' : 'That is above the 2-point target. Review the skill rules and the job wording.'}</p>
    <p class="hint">Names, pronouns and college names are not used by the scoring. This check confirms that.</p></section>` : '';

  return `<div class="page">
    <div class="page-head">
      <h1>Recruiter workspace</h1>
      <div class="row gap wrap">
        <label class="switch-row"><span class="switch"><input type="checkbox" data-change="blind" ${blind ? 'checked' : ''}><span class="track"></span></span><span><strong>Blind mode</strong></span></label>
        <button class="btn" data-action="toggleCustomise" aria-expanded="${ui.customise}">Customise</button>
      </div>
    </div>
    ${customise}
    <div class="grid-main">
      <div class="stack">${uploadCard}${jobCard}</div>
      <div class="stack">
        <div class="kpis">
          <div class="kpi card"><span>Average fit</span><strong>${avg ?? '–'}</strong><small>out of 100</small></div>
          <div class="kpi card lime"><span>Strong matches</span><strong>${strong}</strong><small>score 70 or more</small></div>
          <div class="kpi card coral"><span>Needs review</span><strong>${review}</strong><small>score under 50</small></div>
        </div>
        <section class="card stack" aria-label="Ranking">
          <div class="toolbar">
            <label>Minimum score <output>${ui.minScore}</output><input type="range" min="0" max="100" value="${ui.minScore}" data-input="minScore" data-change="minScore"></label>
            <label class="check"><input type="checkbox" data-change="mustOnly" ${ui.mustOnly ? 'checked' : ''}> Must-haves met only</label>
            <label>Find a skill<input type="search" value="${esc(ui.query)}" data-change="query" placeholder="e.g. Excel"></label>
          </div>
          <div class="row gap wrap">
            <button class="btn small" data-action="exportCsv" ${res && res.length ? '' : 'disabled'}>Export CSV</button>
            <button class="btn small" data-action="exportJson" ${res && res.length ? '' : 'disabled'}>Export JSON</button>
            <button class="btn small" data-action="biasCheck" ${res && res.length ? '' : 'disabled'}>Run bias check</button>
            <a class="btn small" href="#/recruiter/compare" ${ui.selected.size >= 2 ? '' : 'aria-disabled="true" tabindex="-1" style="opacity:.5"'}>Compare selected (${ui.selected.size})</a>
          </div>
          <p class="hint export-note">Exports always include names, email addresses and phone numbers, whatever blind mode is set to.</p>
          ${body}
        </section>
        ${bias}
        <p class="disclaimer">Scores support human judgment. They do not make hiring decisions.</p>
      </div>
    </div>
  </div>`;
}

// Personal details, shown only when blind mode is off. Read at upload time.
function personalBlock(c) {
  if (!c.contactSaved) {
    return '<h3>Personal details</h3><p class="hint">Not saved for this resume, because it was added before this option existed. Remove it and upload it again to see them.</p>';
  }
  const row = (k, v) => `<p><strong>${k}:</strong> ${v ? esc(v) : '<span class="hint">Not found in the resume</span>'}</p>`;
  return `<h3>Personal details</h3>
        ${row('Name', c.name)}
        ${row('Email', c.email)}
        ${row('Phone', (c.phones || []).join(', '))}
        ${row('Links', (c.links || []).join(', '))}`;
}

export function recruiterDetail(m, ctx) {
  const s = ctx.S;
  const res = ctx.rankings() || [];
  const id = m[1];
  const c = s.candidates.find((x) => x.id === id);
  const r = res.find((x) => x.id === id);
  const job = activeJob(s);
  if (!c || !r || !job) return `<div class="page narrow"><p class="empty">That resume is not in the ranking. <a href="#/recruiter">Back to the workspace</a>.</p></div>`;
  const label = blindLabelsFor(s).get(id);
  const shown = labelsFor(s).get(id);
  const blind = s.settings.blindMode;
  const bars = [['skill', 'Skills'], ['keyword', 'Wording'], ['experience', 'Experience'], ['education', 'Education']].map(([k, l]) => `
    <div class="bar-row"><span>${l}</span><div class="bar" role="img" aria-label="${l} ${r.breakdown[k]} out of 100"><i class="${scoreClass(r.breakdown[k])}" style="width:${r.breakdown[k]}%"></i></div><b>${r.breakdown[k]}</b></div>`).join('');
  const qs = interviewQuestions(job, r);
  return `<div class="page">
    <p><a href="#/recruiter">← Back to the ranking</a></p>
    <div class="detail-grid">
      <section class="card stack">
        <h1>${esc(shown)}</h1>
        ${blind ? '<p class="hint">Blind mode is on. Name and filename are hidden on screen.</p>' : `<p class="hint">${esc(label)} · ${esc(c.filename)}</p>`}
        <div class="row gap center-y">${scoreBadge(r.score, true)}<span>Fit score for <strong>${esc(job.analysis?.title || job.title || 'this job')}</strong></span></div>
        ${bars}
        ${blind ? '' : personalBlock(c)}
      </section>
      <section class="card stack">
        <h2>Matched skills</h2>
        <div class="chips">${r.matched.map((x) => chip(x, 'hit')).join('') || '<span class="hint">None found</span>'}</div>
        ${r.citations?.length ? `<h2>Where each match was found</h2><ul class="reasons">${r.citations.map((c) => `<li><strong>${esc(c.skill)}</strong>${c.byMeaning ? ' <span class="hint">(by meaning)</span>' : ''}: “${esc(c.source.length > 160 ? c.source.slice(0, 157) + '…' : c.source)}”</li>`).join('')}</ul>` : ''}
        <h2>Missing must-haves</h2>
        <div class="chips">${r.missingMust.map((x) => chip(x, 'miss')).join('') || '<span class="hint">None. Every must-have was found.</span>'}</div>
        ${r.missingNice.length ? `<h2>Missing nice-to-haves</h2><div class="chips">${r.missingNice.map((x) => chip(x)).join('')}</div>` : ''}
      </section>
      <section class="card stack">
        <h2>Why this score</h2>
        <ul class="reasons">${r.explanation.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      </section>
      <section class="card stack">
        <div class="row between"><h2>Interview questions</h2><span class="tag">Rule-based</span></div>
        <ol class="qs">${qs.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
      </section>
    </div>
    <div class="row gap wrap" style="margin-top:16px">
      <button class="btn" data-action="addCompare" data-id="${id}">Add to compare</button>
      <a class="btn primary" href="#/recruiter/compare">Open comparison</a>
    </div>
    <section class="card stack full-resume" aria-labelledby="full-h" style="margin-top:16px">
      <div class="row between"><h2 id="full-h">Full resume</h2><span class="tag">Personal details removed</span></div>
      <p class="hint">${blind ? 'Blind mode hides the name and filename above. The text below can still name schools or employers.' : 'Name and contact details were removed when this resume was added. Everything else is shown as it was read.'}</p>
      <p class="hint">${blind ? 'Blind mode hides the name and filename above. The text below can still name schools or employers.' : 'Names and contact details are shown above. The text below has them removed.'}</p>
      <div class="resume-text" tabindex="0" role="region" aria-labelledby="full-h" data-lenis-prevent>${esc(c.redacted || '')}</div>
    </section>
  </div>`;
}

export function recruiterCompare(m, ctx) {
  const s = ctx.S;
  const res = ctx.rankings() || [];
  const labels = labelsFor(s);
  const picked = res.filter((r) => ui.selected.has(r.id)).slice(0, 3);
  if (picked.length < 2) {
    return `<div class="page narrow"><h1>Compare candidates</h1><p class="empty">Select two or three candidates on the <a href="#/recruiter">workspace</a> first.</p></div>`;
  }
  const job = activeJob(s);
  const best = picked.reduce((a, b) => (b.score > a.score ? b : a));
  const cards = picked.map((r) => {
    const minYears = job?.analysis?.minYears || 0;
    return `<article class="card cmp stack">
      <h2>${esc(labels.get(r.id))}</h2>
      ${scoreBadge(r.score, true)}
      <dl>
        <div><dt>Must-haves met</dt><dd>${r.mustTotal ? `${r.mustMet} of ${r.mustTotal}` : 'None set'}</dd></div>
        <div><dt>Missing skills</dt><dd>${r.missingMust.slice(0, 4).map(esc).join(', ') || 'None'}</dd></div>
        <div><dt>Experience</dt><dd>${r.years} years${minYears ? ` (asks for ${minYears}+)` : ''}</dd></div>
      </dl>
    </article>`;
  }).join('');
  const diffs = picked.map((r) => {
    const others = picked.filter((o) => o.id !== r.id);
    const unique = r.missingMust.filter((x) => others.every((o) => !o.missingMust.includes(x)));
    if (unique.length) return `<li>${esc(labels.get(r.id))} is missing ${unique.map(esc).join(', ')}, which the others have.</li>`;
    if (!r.missingMust.length) return `<li>${esc(labels.get(r.id))} meets every must-have.</li>`;
    return '';
  }).join('');
  return `<div class="page">
    <div class="page-head"><h1>Compare candidates</h1><a class="btn" href="#/recruiter">Back to ranking</a></div>
    <div class="cmp-grid">${cards}</div>
    <section class="card lime stack">
      <div class="row between"><h2>Where they differ</h2><span class="tag">Rule-based</span></div>
      <ul class="reasons"><li>${esc(labels.get(best.id))} scores highest at ${best.score} out of 100.</li>${diffs}</ul>
    </section>
    <p class="disclaimer">Scores support human judgment. They do not make hiring decisions.</p>
  </div>`;
}

// ---------- actions and change handlers ----------

function updateJob(fn) {
  S.update((s) => {
    const job = activeJob(s);
    if (job) fn(job, s);
  });
}

async function readFiles(files) {
  const added = [];
  const failed = [];
  for (const file of files) {
    try {
      if (file.size > MAX_BYTES) throw new Error('over 10 MB');
      const text = await fileToText(file);
      const x = extractResume(text);
      const contact = contactDetails(text);
      if (!x.redacted.trim()) { failed.push(`${file.name} (no readable text)`); continue; }
      added.push({
        id: crypto.randomUUID(),
        filename: file.name,
        sizeKB: Math.max(1, Math.round(file.size / 1024)),
        redacted: x.redacted,
        // Read once, at upload. Shown on screen and in exports; never used for scoring. Resumes added before this change stay blank.
        contactSaved: true,
        name: contact.name,
        email: contact.email,
        phones: contact.phones,
        links: contact.links,
        years: x.years,
        degrees: x.degrees,
        skills: x.skills,
        addedAt: new Date().toISOString(),
      });
    } catch (e) {
      failed.push(`${file.name} (${e.message})`);
    }
  }
  return { added, failed };
}

register({
  analyseJob: () => {
    const title = document.getElementById('job-title').value.trim();
    const text = document.getElementById('job-text').value.trim();
    if (text.length < 40) { toast('Paste a fuller job description (at least a few lines).'); return; }
    const analysis = analyzeJD(text);
    S.update((s) => {
      const existing = activeJob(s);
      if (existing) {
        existing.title = title || analysis.title;
        existing.text = text;
        existing.analysis = analysis;
        existing.edits = { addMust: [], addNice: [], remove: [] };
      } else {
        const job = { id: crypto.randomUUID(), title: title || analysis.title, text, analysis, edits: { addMust: [], addNice: [], remove: [] } };
        s.jobs = [job];
        s.activeJobId = job.id;
      }
    });
    toast(`Found ${analysis.must.length} must-haves and ${analysis.nice.length} nice-to-haves. Check them below.`);
  },
  addSkill: (el) => {
    const kind = el.dataset.kind;
    const input = document.getElementById(`add-${kind}`);
    const raw = (input?.value || '').trim();
    if (!raw) return;
    const name = findSkills(raw)[0] || raw.slice(0, 60);
    updateJob((job) => {
      const e = job.edits;
      e.remove = (e.remove || []).filter((x) => x !== name);
      if (kind === 'must') {
        e.addMust = [...new Set([...(e.addMust || []), name])];
        e.addNice = (e.addNice || []).filter((x) => x !== name);
      } else {
        e.addNice = [...new Set([...(e.addNice || []), name])];
        e.addMust = (e.addMust || []).filter((x) => x !== name);
      }
    });
    if (input) input.value = '';
  },
  removeSkill: (el) => {
    const name = el.dataset.skill;
    updateJob((job) => {
      const e = job.edits;
      e.addMust = (e.addMust || []).filter((x) => x !== name);
      e.addNice = (e.addNice || []).filter((x) => x !== name);
      e.remove = [...new Set([...(e.remove || []), name])];
    });
  },
  clearCandidates: async () => {
    const ok = await confirmDialog({ title: 'Remove all resumes?', body: 'This removes every resume from the ranking. The job stays.', okLabel: 'Remove all', danger: true });
    if (!ok) return;
    S.update((s) => { s.candidates = []; });
    ui.selected.clear();
    ui.bias = null;
  },
  toggleCustomise: () => { ui.customise = !ui.customise; render(); },
  resetWeights: () => { S.update((s) => { s.settings.weights = { ...DEFAULT_WEIGHTS }; }); },
  toggleSelect: (el) => {
    const id = el.dataset.id;
    if (el.checked) {
      if (ui.selected.size >= 3) { el.checked = false; toast('You can compare up to three candidates.'); return; }
      ui.selected.add(id);
    } else ui.selected.delete(id);
    render();
  },
  addCompare: (el) => {
    if (ui.selected.size >= 3 && !ui.selected.has(el.dataset.id)) { toast('You can compare up to three candidates.'); return; }
    ui.selected.add(el.dataset.id);
    toast('Added to comparison.');
    render();
  },
  biasCheck: () => {
    const s = S.get();
    const job = activeJob(s);
    if (!job || !s.candidates.length) return;
    const jd = { ...effectiveSkills(job), text: job.analysis?.text || job.text || '' };
    const score = (text) => {
      const x = extractResume(text);
      return scoreBatch({ jd, candidates: [{ id: 'x', redacted: text, years: x.years, degrees: findDegrees(text) }], weights: s.settings.weights })[0].score;
    };
    ui.bias = biasCheck(s.candidates.slice(0, 40).map((c) => c.redacted), score);
    render();
  },
  exportCsv: () => {
    const s = S.get();
    const res = visible(ui.results || [], labelsFor(s));
    const byId = new Map(s.candidates.map((c) => [c.id, c]));
    const head = ['Rank', 'Candidate', 'Name', 'Email', 'Phone', ...(s.settings.blindMode ? [] : ['File']), 'Fit (0-100)', 'Must-haves met', 'Must-haves total', 'Matched', 'Missing must-haves', 'Filtered'];
    const lines = [head.join(',')];
    res.forEach((r, i) => {
      const c = byId.get(r.id);
      lines.push([i + 1, blindLabelsFor(s).get(r.id), c.name || '', c.email || '', (c.phones || []).join('; '), ...(s.settings.blindMode ? [] : [c.filename]), r.score, r.mustMet, r.mustTotal, r.matched.join('; '), r.missingMust.join('; '), r.filtered ? 'yes' : 'no'].map(csvCell).join(','));
    });
    download(lines.join('\n'), 'shortgrain-ranking.csv', 'text/csv');
  },
  exportJson: () => {
    const s = S.get();
    const job = activeJob(s);
    const byId = new Map(s.candidates.map((c) => [c.id, c]));
    const data = {
      job: job?.analysis?.title || job?.title || '',
      generated: new Date().toISOString(),
      blindMode: s.settings.blindMode,
      weights: s.settings.weights,
      candidates: visible(ui.results || [], labelsFor(s)).map((r, i) => ({
        rank: i + 1,
        label: blindLabelsFor(s).get(r.id),
        name: byId.get(r.id).name || '',
        email: byId.get(r.id).email || '',
        phones: byId.get(r.id).phones || [],
        ...(s.settings.blindMode ? {} : { file: byId.get(r.id).filename }),
        fit: r.score,
        breakdown: r.breakdown,
        mustHaves: `${r.mustMet} of ${r.mustTotal}`,
        matched: r.matched,
        missingMust: r.missingMust,
        filtered: r.filtered,
        explanation: r.explanation,
      })),
    };
    download(JSON.stringify(data, null, 2), 'shortgrain-ranking.json', 'application/json');
  },
  // The number beside the slider follows the thumb while it moves. The ranking itself
  // refreshes when the slider is released (the change handler below), so the page does not
  // rebuild under the thumb during a drag.
  // Weight sliders: the number follows the thumb; the weight is saved and the ranking refreshes on release.
  'input:weight': (el) => {
    const out = el.closest('label')?.querySelector('output');
    if (out) out.textContent = el.value;
  },
  'input:minScore': (el) => {
    ui.minScore = Number(el.value);
    const out = el.closest('label')?.querySelector('output');
    if (out) out.textContent = String(ui.minScore);
  },
}, {
  blind: (el) => { S.update((s) => { s.settings.blindMode = el.checked; }); },
  minScore: (el) => { ui.minScore = Number(el.value); render(); },
  mustOnly: (el) => { ui.mustOnly = el.checked; render(); },
  query: (el) => { ui.query = el.value.trim(); render(); },
  weight: (el) => { S.update((s) => { s.settings.weights = { ...s.settings.weights, [el.dataset.key]: Number(el.value) }; }); },
  hardFilter: (el) => { S.update((s) => { s.settings.hardFilter = el.checked; }); },
  upload: async (el) => {
    const files = Array.from(el.files || []).slice(0, 100);
    if (!files.length) return;
    if (!activeJob(S.get())) { toast('Analyse a job first, so each resume can be scored against it.'); el.value = ''; return; }
    toast(`Reading ${files.length} file${files.length === 1 ? '' : 's'}…`);
    const { added, failed } = await readFiles(files);
    if (added.length) S.update((s) => { s.candidates = [...s.candidates, ...added]; });
    el.value = '';
    ui.bias = null;
    ui.flash = `Added ${added.length} resume${added.length === 1 ? '' : 's'}.${failed.length ? ` Could not read ${failed.length}: ${failed.slice(0, 3).join('; ')}.` : ''}`;
    render();
  },
});

export { labelsFor, scoreClass };
