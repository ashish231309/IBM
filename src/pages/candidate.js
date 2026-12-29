// Candidate mode: ATS readiness, job match, tailoring, tips, practice questions, and the one-page builder.
import * as S from '../state.js';
import { render } from '../app.js';
import { register, ui } from '../registry.js';
import { esc, toast, downloadBlob } from '../ui/dom.js';
import { atsReadiness } from '../core/ats.js';
import { analyzeJD, effectiveSkills } from '../core/jd.js';
import { extractResume } from '../core/extract.js';
import { scoreBatch } from '../core/match.js';
import { candidateTips, practiceQuestions } from '../core/advice.js';
import { emptyProfile, importResume, jdSuggestions, toLines, checkProfile } from '../core/builder.js';
import { renderPDF, renderDOCX } from '../core/export.js';
import { askAssistant, askJSON, buildPrompt } from '../core/llm.js';
import { extractSkills } from '../core/ai-extract.js';
import { checkRewrite, scoreGuard } from '../core/ai-ground.js';
import { TAILOR_PROMPT } from '../core/prompts/tailor.v1.js';
import { fileToText } from '../ingest.js';

const jobAnalysis = (s) => (s.me.job && s.me.job.trim().length > 40 ? analyzeJD(s.me.job) : null);

function matchFor(resume, jobA) {
  if (!jobA) return null;
  const x = extractResume(resume);
  const eff = effectiveSkills({ analysis: jobA });
  const r = scoreBatch({ jd: { ...eff, text: jobA.text }, candidates: [{ id: 'me', redacted: x.redacted, years: x.years, degrees: x.degrees }] })[0];
  const total = eff.must.length + eff.nice.length;
  return { match: r.score, tailoring: total ? Math.round((r.matched.length / total) * 100) : null, r, eff };
}

export function candidateHome(m, ctx) {
  const s = ctx.S;
  const resume = s.me.resume || '';
  const hasResume = resume.trim().length > 0;
  const jobA = jobAnalysis(s);
  const ats = hasResume ? atsReadiness(resume) : null;
  const mt = hasResume ? matchFor(resume, jobA) : null;
  const tips = hasResume ? candidateTips(resume, jobA) : [];
  const questions = jobA ? practiceQuestions(jobA) : ['Describe the work you are most proud of, and what you did yourself.', 'Tell me about a time you learned a new tool quickly.', 'What kind of role do you want next, and why?'];
  const ai = s.settings.ai;
  const aiReady = ai.enabled && ai.apiKey;

  const checks = ats ? `<ul class="checks">${ats.checks.map((c) => `<li class="${c.pass ? 'ok' : 'fix'}"><b>${c.pass ? 'Pass' : 'Fix'}</b> ${esc(c.label)}${c.pass ? '' : `<br><small>${esc(c.fix)}</small>`}</li>`).join('')}</ul>` : '<p class="hint">Save your resume to see the checks.</p>';

  return `<div class="page">
    <div class="page-head"><h1>Your job search</h1><a class="btn primary" href="#/candidate/builder">Open resume builder</a></div>
    <div class="grid-main">
      <div class="stack">
        <section class="card stack" aria-labelledby="my-h">
          <h2 id="my-h">Your resume</h2>
          <label class="drop"><input class="sr" type="file" accept=".txt,.pdf,.docx" data-change="meUpload"><span class="drop-title">Upload resume</span><small>TXT, PDF or DOCX</small></label>
          <label>Or paste it here<textarea id="me-resume" rows="10" placeholder="Paste your resume text">${esc(resume)}</textarea></label>
          <div class="row gap wrap"><button class="btn primary" data-action="saveMe">Save resume</button>${s.me.savedAt ? `<span class="hint">Saved ${esc(new Date(s.me.savedAt).toLocaleTimeString('en-IN', { timeStyle: 'short' }))}</span>` : ''}</div>
          <p class="hint">Your file stays on this device. Nothing is sent anywhere unless you add your own AI key.</p>
        </section>
        <section class="card stack" aria-labelledby="job-h">
          <h2 id="job-h">Target job (optional)</h2>
          <label>Paste a job description<textarea id="me-job" rows="6" placeholder="Paste the job you want">${esc(s.me.job || '')}</textarea></label>
          <div><button class="btn" data-action="saveJob">Save job</button></div>
          ${jobA ? `<p class="hint">Must-haves found: ${effectiveSkills({ analysis: jobA }).must.map(esc).join(', ') || 'none'}</p>` : ''}
        </section>
      </div>
      <div class="stack">
        <div class="kpis">
          <div class="kpi card lime"><span>ATS readiness</span><strong>${ats ? ats.score : '–'}</strong><small>out of 100</small></div>
          <div class="kpi card"><span>Job match</span><strong>${mt ? mt.match : '–'}</strong><small>${jobA ? 'out of 100' : 'add a job to see this'}</small></div>
          <div class="kpi card coral"><span>Tailoring</span><strong>${mt && mt.tailoring !== null ? mt.tailoring : '–'}</strong><small>requirements covered</small></div>
        </div>
        <section class="card stack" aria-labelledby="ats-h"><h2 id="ats-h">ATS readiness checks</h2>${checks}
          <p class="hint">ATS readiness shows how cleanly a resume can be read. It does not predict any one company's screening.</p></section>
        <section class="card stack" aria-labelledby="tip-h">
          <div class="row between"><h2 id="tip-h">Next steps</h2><span class="tag">Rule-based</span></div>
          ${tips.length ? `<ul class="reasons">${tips.map((t) => `<li>${esc(t.text)}</li>`).join('')}</ul>` : '<p class="hint">Save your resume to get tips.</p>'}
          ${ui.aiTip.me ? `<div class="aitip"><span class="tag">AI tip, optional</span><p>${esc(ui.aiTip.me)}</p></div>` : ''}
          ${hasResume && aiReady ? '<div><button class="btn small" data-action="getAiTip">Get an AI tip</button></div>' : ''}
          ${hasResume && !aiReady ? '<p class="hint">Want an extra AI tip? Add your own key in <a href="#/settings">Settings</a>. Tips work without it.</p>' : ''}
        </section>
        <section class="card stack" aria-labelledby="q-h">
          <div class="row between"><h2 id="q-h">Practice questions</h2><span class="tag">Rule-based</span></div>
          <ol class="qs">${questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
        </section>
      </div>
    </div>
  </div>`;
}

// Reads every builder field from the page. Called before any change, so typed text is never lost.
function readForm(prev) {
  const v = (id) => document.getElementById(id)?.value ?? '';
  const list = (t) => t.split(',').map((x) => x.trim()).filter(Boolean);
  const lines = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);
  // Include checkboxes. A missing checkbox keeps the previous value.
  const on = (id, fallback) => { const el = document.getElementById(id); return el ? el.checked : fallback; };
  const experience = [];
  for (let i = 0; document.getElementById(`x${i}_title`); i++) {
    experience.push({ title: v(`x${i}_title`).trim(), company: v(`x${i}_company`).trim(), dates: v(`x${i}_dates`).trim(), bullets: lines(v(`x${i}_bullets`)), include: on(`x${i}_on`, prev.experience?.[i]?.include !== false) });
  }
  const education = [];
  for (let i = 0; document.getElementById(`e${i}_degree`); i++) {
    education.push({ degree: v(`e${i}_degree`).trim(), school: v(`e${i}_school`).trim(), year: v(`e${i}_year`).trim(), include: on(`e${i}_on`, prev.education?.[i]?.include !== false) });
  }
  return {
    ...prev,
    name: v('f_name').trim(), email: v('f_email').trim(), phone: v('f_phone').trim(), location: v('f_location').trim(),
    headline: v('f_headline').trim(), summary: v('f_summary').trim(), skills: list(v('f_skills')), certifications: list(v('f_certs')),
    experience, education,
    includeSummary: on('f_incSummary', prev.includeSummary !== false),
    includeSkills: on('f_incSkills', prev.includeSkills !== false),
    includeCerts: on('f_incCerts', prev.includeCerts !== false),
  };
}

// Local counts only. They are never sent anywhere.
const bump = (k) => S.update((s) => {
  const a = s.aiStats || { shown: 0, blocked: 0, fallbacks: 0 };
  s.aiStats = { ...a, [k]: (a[k] || 0) + 1 };
});

const resumeText = (p) => toLines(p).map((l) => l.text).join('\n');

// Suggested rewrite card. A blocked rewrite shows the reason, never the text.
function tailorCard(t) {
  if (t.blocked) {
    return `<section class="card stack" aria-live="polite"><h2>Rewrite not shown</h2><p>${esc(t.blocked)}</p>
      <div><button class="btn small" data-action="rejectRewrite">Close</button></div></section>`;
  }
  const score = t.score ? `<p class="hint">Job match score: ${t.score.before} before, ${t.score.after} after.</p>` : '';
  return `<section class="card stack" aria-live="polite" aria-labelledby="tl-h">
    <h2 id="tl-h">Suggested rewrite</h2>
    <p class="hint">Original</p><p>${esc(t.original)}</p>
    <p class="hint">Rewrite. Every number and skill in it also appears in your original line.</p><p>${esc(t.rewrite)}</p>
    ${score}
    <div class="row gap wrap"><button class="btn small primary" data-action="acceptRewrite">Use this line</button><button class="btn small" data-action="rejectRewrite">Keep my line</button></div>
  </section>`;
}

const field = (id, label, value, type = 'text') => `<label>${label}<input id="${id}" type="${type}" value="${esc(value)}"></label>`;

export function builderPage(m, ctx) {
  const s = ctx.S;
  const p = { ...emptyProfile(), ...s.builder.profile };
  const jobA = jobAnalysis(s);
  const sugg = jobSuggestions(p, jobA, s.builder.decisions || {});
  const lines = toLines(p);
  const { warnings, words } = checkProfile(p);
  const exp = ui.builderExport;
  const aiOn = !!(s.settings.ai.enabled && s.settings.ai.apiKey);

  const roles = p.experience.map((e, i) => `<fieldset class="role">
      <legend>Role ${i + 1}</legend>
      <div class="grid-2col">${field(`x${i}_title`, 'Job title', e.title)}${field(`x${i}_company`, 'Company', e.company)}${field(`x${i}_dates`, 'Dates (for example Jan 2021 – Mar 2023)', e.dates)}</div>
      <label>Achievements, one per line<textarea id="x${i}_bullets" rows="4">${esc((e.bullets || []).join('\n'))}</textarea></label>
      ${aiOn && (e.bullets || []).some((b) => b.trim()) ? `<div class="row gap wrap">${(e.bullets || []).map((b, j) => (b.trim() ? `<button class="btn small" data-action="suggestRewrite" data-role="${i}" data-index="${j}">Suggest rewrite for line ${j + 1}</button>` : '')).join('')}</div>` : ''}
      <label class="check"><input type="checkbox" id="x${i}_on" data-change="builderInclude" ${e.include !== false ? 'checked' : ''}> Include this role in the download</label>
      <div><button class="btn small danger" data-action="removeRole" data-index="${i}">Remove role</button></div>
    </fieldset>`).join('');
  const edus = p.education.map((e, i) => `<fieldset class="role">
      <legend>Education ${i + 1}</legend>
      <div class="grid-2col">${field(`e${i}_degree`, 'Degree', e.degree)}${field(`e${i}_school`, 'School or college', e.school)}${field(`e${i}_year`, 'Year', e.year)}</div>
      <label class="check"><input type="checkbox" id="e${i}_on" data-change="builderInclude" ${e.include !== false ? 'checked' : ''}> Include this in the download</label>
      <div><button class="btn small danger" data-action="removeEdu" data-index="${i}">Remove</button></div>
    </fieldset>`).join('');

  return `<div class="page">
    <div class="page-head"><h1>Resume builder</h1>
      <div class="row gap wrap"><a class="btn" href="#/candidate">Back</a><button class="btn" data-action="importMe">Start from my saved resume</button></div>
    </div>
    <p class="lead">One page, single column, ATS friendly. Only what you enter here appears. Nothing is added for you.</p>
    <div class="grid-main">
      <div class="stack">
        <section class="card stack"><h2>Your details</h2>
          <div class="grid-2col">${field('f_name', 'Full name', p.name)}${field('f_email', 'Email', p.email, 'email')}${field('f_phone', 'Phone', p.phone)}${field('f_location', 'City, state', p.location)}</div>
          ${field('f_headline', 'Headline (optional, for example "Recruiter, technology hiring")', p.headline)}
          <label>Summary (two lines, optional)<textarea id="f_summary" rows="3">${esc(p.summary)}</textarea></label>
          <label class="check"><input type="checkbox" id="f_incSummary" data-change="builderInclude" ${p.includeSummary !== false ? 'checked' : ''}> Include the summary in the download (your text is kept either way)</label>
          <label>Skills, comma separated<input id="f_skills" value="${esc(p.skills.join(', '))}"></label>
          <label class="check"><input type="checkbox" id="f_incSkills" data-change="builderInclude" ${p.includeSkills !== false ? 'checked' : ''}> Include skills in the download</label>
        </section>
        <section class="card stack"><h2>Experience</h2>${roles || '<p class="hint">No roles yet.</p>'}
          <div><button class="btn small" data-action="addRole">Add role</button></div></section>
        <section class="card stack"><h2>Education</h2>${edus || '<p class="hint">No education yet.</p>'}
          <div><button class="btn small" data-action="addEdu">Add education</button></div></section>
        <section class="card stack"><h2>Certifications (optional)</h2>
          <label>Comma separated<input id="f_certs" value="${esc(p.certifications.join(', '))}"></label>
          <label class="check"><input type="checkbox" id="f_incCerts" data-change="builderInclude" ${p.includeCerts !== false ? 'checked' : ''}> Include certifications in the download</label></section>
        <div class="row gap"><button class="btn" data-action="saveDraft">Save draft</button>${s.builder.savedAt ? `<span class="hint">Draft saved ${esc(new Date(s.builder.savedAt).toLocaleTimeString('en-IN', { timeStyle: 'short' }))}</span>` : ''}</div>
      </div>
      <div class="stack">
        <section class="card stack" aria-labelledby="sg-h">
          <h2 id="sg-h">From the job description</h2>
          ${!jobA ? '<p class="hint">Save a target job on the <a href="#/candidate">home page</a> to see keyword questions here.</p>'
      : sugg.length ? `<p class="hint">Each item is a question. Add a skill only if you have used it.</p>
          ${sugg.map((x) => `<div class="sugg"><p>${esc(x.question)}</p><div class="row gap"><button class="btn small primary" data-action="acceptSkill" data-skill="${esc(x.skill)}">Yes, add it</button><button class="btn small" data-action="rejectSkill" data-skill="${esc(x.skill)}">No</button></div></div>`).join('')}`
        : '<p class="hint">No missing keywords. Nice work.</p>'}
        </section>
        ${ui.tailor ? tailorCard(ui.tailor) : ''}
        ${warnings.length ? `<section class="card coral stack" aria-live="polite"><h2>Before you export</h2><ul class="reasons">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>` : ''}
        <section class="card stack" aria-labelledby="pv-h">
          <h2 id="pv-h">Preview</h2>
          <div class="sheet" aria-label="Resume preview">${lines.map((l) => `<div class="pl pl-${l.t}">${l.t === 'bullet' ? '• ' : ''}${esc(l.text)}</div>`).join('') || '<p class="hint">Your resume preview appears here.</p>'}</div>
          <p class="hint">About ${words} words. One page holds about 600.</p>
        </section>
        <section class="card stack" aria-labelledby="ex-h">
          <h2 id="ex-h">Download</h2>
          <p class="hint">The preview shows exactly what the file will contain. Switch off anything you do not want included.</p>
          <label class="check"><input type="checkbox" data-change="exportPick" data-key="pdf" ${exp.pdf ? 'checked' : ''}> PDF</label>
          <label class="check"><input type="checkbox" data-change="exportPick" data-key="docx" ${exp.docx ? 'checked' : ''}> Word (DOCX)</label>
          <div><button class="btn primary" data-action="exportResume">Download resume</button></div>
        </section>
      </div>
    </div>
  </div>`;
}

function jobSuggestions(p, jobA, decisions) {
  return jdSuggestions(p, jobA).filter((x) => !decisions[x.skill]);
}

const slug = (n) => (n || 'my').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'resume';

register({
  saveMe: () => {
    const text = document.getElementById('me-resume').value;
    const job = document.getElementById('me-job')?.value ?? undefined;
    S.update((s) => { s.me.resume = text; if (job !== undefined) s.me.job = job; s.me.savedAt = new Date().toISOString(); });
    toast('Resume saved on this device.');
  },
  saveJob: () => {
    const job = document.getElementById('me-job').value;
    S.update((s) => { s.me.job = job; });
    toast(job.trim().length > 40 ? 'Job saved.' : 'Paste a fuller job description to get matching.');
  },
  meUpload: async (el) => {
    const file = el.files?.[0];
    if (!file) return;
    try {
      const text = await fileToText(file);
      if (!text.trim()) { toast('No text found in that file. Try a text-based PDF or DOCX.'); return; }
      S.update((s) => { s.me.resume = text; s.me.resumeFile = file.name; s.me.savedAt = new Date().toISOString(); });
      toast(`Loaded ${file.name}.`);
    } catch (e) { toast(e.message); }
    el.value = '';
  },
  getAiTip: async () => {
    const s = S.get();
    const jobA = jobAnalysis(s);
    const x = extractResume(s.me.resume);
    const eff = jobA ? effectiveSkills({ analysis: jobA }) : { must: [] };
    const missing = eff.must.filter((k) => !x.skills.includes(k));
    const prompt = buildPrompt({ jobTitle: jobA?.title, missingSkills: missing, years: x.years, degrees: x.degrees });
    toast('Asking your AI provider…');
    const text = await askAssistant({ baseUrl: s.settings.ai.baseUrl, apiKey: s.settings.ai.apiKey, model: s.settings.ai.model, prompt });
    if (!text) { toast('AI tip unavailable right now. Rule-based tips are shown.'); return; }
    ui.aiTip.me = text;
    render();
  },

  importMe: async () => {
    const s = S.get();
    if (!s.me.resume.trim()) { toast('Save a resume on the home page first.'); return; }
    const rules = importResume(s.me.resume);
    let profile = rules;
    let msg = 'Copied from your saved resume. Check every line.';
    const ai = s.settings.ai;
    if (ai.enabled && ai.apiKey) {
      toast('Reading your resume with AI…');
      const out = await extractSkills({ raw: s.me.resume, ai });
      if (out.source === 'ai') {
        profile = { ...rules, skills: [...new Set([...out.skills, ...rules.skills])] };
        msg = `AI found ${out.skills.length} skills.${out.dropped ? ` ${out.dropped} not found in your text were dropped.` : ''} Check every line.`;
      } else {
        bump('fallbacks');
        msg = `AI unavailable (${out.reason}). Rule-based import used. Check every line.`;
      }
    }
    ui.tailor = null;
    S.update((b) => { b.builder.profile = profile; b.builder.decisions = {}; });
    toast(msg);
  },
  suggestRewrite: async (el) => {
    const s = S.get();
    const ai = s.settings.ai;
    if (!(ai.enabled && ai.apiKey)) { toast('Turn on AI tips in Settings and save a key first.'); return; }
    const p = readForm(s.builder.profile);
    const ri = Number(el.dataset.role);
    const bi = Number(el.dataset.index);
    const bullet = p.experience[ri]?.bullets?.[bi];
    if (!bullet) { toast('That line is empty.'); return; }
    const jobA = jobAnalysis(s);
    const eff = jobA ? effectiveSkills({ analysis: jobA }) : { must: [], nice: [] };
    toast('Asking your AI provider…');
    const answer = await askJSON({
      baseUrl: ai.baseUrl, apiKey: ai.apiKey, model: ai.model,
      system: TAILOR_PROMPT.system,
      prompt: TAILOR_PROMPT.build({ bullet, jobTitle: jobA?.title, keywords: [...eff.must, ...eff.nice].slice(0, 12) }),
    });
    const rewrite = typeof answer?.rewrite === 'string' ? answer.rewrite.trim() : '';
    if (!rewrite || rewrite.length > 300) { bump('blocked'); ui.tailor = { blocked: 'No usable rewrite came back in time. Your line is unchanged.' }; render(); return; }
    const check = checkRewrite(bullet, rewrite);
    if (!check.ok) { bump('blocked'); ui.tailor = { blocked: `The rewrite adds ${check.problems.join(', ')}, which is not in your original line. It was not shown.` }; render(); return; }
    let score = null;
    if (jobA) {
      const next = structuredClone(p);
      next.experience[ri].bullets[bi] = rewrite;
      const before = matchFor(resumeText(p), jobA)?.match;
      const after = matchFor(resumeText(next), jobA)?.match;
      if (!scoreGuard(before, after)) { bump('blocked'); ui.tailor = { blocked: `The rewrite would lower the job match from ${before} to ${after}. It was not shown.` }; render(); return; }
      score = { before, after };
    }
    bump('shown');
    ui.tailor = { role: ri, index: bi, original: bullet, rewrite, score };
    render();
  },
  acceptRewrite: () => {
    const t = ui.tailor;
    if (!t || !t.rewrite) return;
    let changed = false;
    S.update((b) => {
      const p = readForm(b.builder.profile);
      if (p.experience[t.role]?.bullets?.[t.index] === t.original) {
        p.experience[t.role].bullets[t.index] = t.rewrite;
        changed = true;
      }
      b.builder.profile = p;
    });
    ui.tailor = null;
    toast(changed ? 'Line updated. Check it reads right.' : 'That line changed since the suggestion. Ask again.');
  },
  rejectRewrite: () => {
    ui.tailor = null;
    render();
  },
  addRole: () => {
    S.update((b) => { b.builder.profile = readForm(b.builder.profile); b.builder.profile.experience.push({ title: '', company: '', dates: '', bullets: [] }); });
  },
  removeRole: (el) => {
    const i = Number(el.dataset.index);
    S.update((b) => { const p = readForm(b.builder.profile); p.experience.splice(i, 1); b.builder.profile = p; });
  },
  addEdu: () => {
    S.update((b) => { b.builder.profile = readForm(b.builder.profile); b.builder.profile.education.push({ degree: '', school: '', year: '' }); });
  },
  removeEdu: (el) => {
    const i = Number(el.dataset.index);
    S.update((b) => { const p = readForm(b.builder.profile); p.education.splice(i, 1); b.builder.profile = p; });
  },
  acceptSkill: (el) => {
    const skill = el.dataset.skill;
    S.update((b) => {
      const p = readForm(b.builder.profile);
      if (!p.skills.includes(skill)) p.skills.push(skill);
      b.builder.profile = p;
      b.builder.decisions = { ...b.builder.decisions, [skill]: 'accepted' };
    });
  },
  rejectSkill: (el) => {
    const skill = el.dataset.skill;
    S.update((b) => { b.builder.decisions = { ...b.builder.decisions, [skill]: 'rejected' }; });
  },
  saveDraft: () => {
    S.update((b) => { b.builder.profile = readForm(b.builder.profile); b.builder.savedAt = new Date().toISOString(); });
    toast('Draft saved on this device.');
  },
  exportResume: async () => {
    const s = S.get();
    const p = readForm(s.builder.profile);
    S.update((b) => { b.builder.profile = p; b.builder.savedAt = new Date().toISOString(); });
    const want = ui.builderExport;
    if (!want.pdf && !want.docx) { toast('Choose PDF, Word, or both.'); return; }
    const lines = toLines(p);
    const base = `${slug(p.name)}-resume`;
    if (want.pdf) {
      const out = await renderPDF(lines);
      if (!out.onepage) { toast('This is too long for one page. Shorten older roles or remove an item.'); return; }
      downloadBlob(out.blob, `${base}.pdf`);
    }
    if (want.docx) {
      const blob = await renderDOCX(lines);
      downloadBlob(blob, `${base}.docx`);
    }
    toast('Resume downloaded.');
  },
}, {
  exportPick: (el) => { ui.builderExport = { ...ui.builderExport, [el.dataset.key]: el.checked }; render(); },
  // Any include checkbox: re-read the whole form, so typed text and the other flags are kept.
  builderInclude: () => S.update((b) => { b.builder.profile = readForm(b.builder.profile); }),
});

