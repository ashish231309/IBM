// App shell: boot, lock and setup screens, top bar, router, and action dispatch.
import * as S from './state.js';
import { esc, MARK, toast, confirmDialog } from './ui/dom.js';
import { scoreAsync } from './scoring.js';
import { effectiveSkills } from './core/jd.js';
import { meaningMatches } from './core/meaning.js';
import { landing } from './pages/landing.js';
import { initMotion, afterRender, prefersReducedMotion } from './motion.js';
import { recruiterHome, recruiterDetail, recruiterCompare } from './pages/recruiter.js';
import { candidateHome, builderPage } from './pages/candidate.js';
import { settingsPage } from './pages/settings.js';
import { privacyPage } from './pages/privacy.js';

export { ui, actions, changes, register } from './registry.js';
import { ui, actions, changes, register } from './registry.js';

const routes = [
  [/^\/?$/, landing],
  [/^\/recruiter$/, recruiterHome],
  [/^\/recruiter\/candidate\/([\w-]+)$/, recruiterDetail],
  [/^\/recruiter\/compare$/, recruiterCompare],
  [/^\/candidate$/, candidateHome],
  [/^\/candidate\/builder$/, builderPage],
  [/^\/settings$/, settingsPage],
  [/^\/privacy$/, privacyPage],
];

export const modeHome = (mode) => (mode === 'recruiter' ? '#/recruiter' : mode === 'candidate' ? '#/candidate' : '#/');

// Ranking cache. Recomputed in the worker when the job, edits, candidates or weights change.
export function rankings(cb) {
  const s = S.get();
  const job = s.jobs.find((j) => j.id === s.activeJobId);
  const eff = job ? effectiveSkills(job) : null;
  const key = JSON.stringify([job?.id, eff, s.candidates.map((c) => c.id), s.settings.weights, s.settings.hardFilter, s.settings.meaningMatch]);
  if (key !== ui.resultsKey) {
    ui.resultsKey = key;
    ui.results = null;
    if (!job || s.candidates.length === 0) { ui.results = []; return ui.results; }
    const payload = {
      jd: { ...eff, text: job.analysis?.text || job.text || '' },
      candidates: s.candidates.map((c) => ({ id: c.id, redacted: c.redacted, years: c.years, degrees: c.degrees, skills: c.skills })),
      weights: s.settings.weights,
      hardFilter: s.settings.hardFilter,
    };
    const run = (semantic) => scoreAsync({ ...payload, semantic })
      .then((res) => { ui.results = res; render(); })
      .catch((e) => { ui.results = []; toast(`Scoring failed: ${e.message}`); render(); });
    if (!s.settings.meaningMatch) { run(null); return ui.results; }
    // Meaning matching is optional. If the model cannot load, keyword matching is used and the user is told why.
    meaningMatches({ jd: payload.jd, candidates: payload.candidates, onStatus: (m) => toast(m) })
      .then((semantic) => run(semantic), (e) => {
        toast('Meaning matching is unavailable right now: the model could not be loaded. Keyword matching is used. Check your connection and try again.');
        run(null);
      });
  }
  return ui.results;
}

// Small credit line under every page.
function siteFooter() {
  return `<footer class="site-foot">Shortgrain was made by Ashish Kumar. © ${new Date().getFullYear()} Ashish Kumar. All rights reserved.</footer>`;
}

function header(current) {
  const s = S.get();
  const mode = s?.mode;
  return `<header class="topbar">
    <a class="brand" href="#/" aria-label="Shortgrain home">${MARK}<span>Shortgrain</span></a>
    <nav class="modes" aria-label="Mode">
      <button class="pill ${mode === 'recruiter' ? 'on' : ''}" data-action="setMode" data-mode="recruiter" aria-pressed="${mode === 'recruiter'}">Recruiter</button>
      <button class="pill ${mode === 'candidate' ? 'on' : ''}" data-action="setMode" data-mode="candidate" aria-pressed="${mode === 'candidate'}">Candidate</button>
    </nav>
    <nav class="links" aria-label="Site">
      <a href="#/settings" ${current === 'settings' ? 'aria-current="page"' : ''}>Settings</a>
      <a href="#/privacy" ${current === 'privacy' ? 'aria-current="page"' : ''}>Privacy</a>
    </nav>
  </header>`;
}

// Pop-up asked once, after a role is picked. Blocks the workspace until answered. The toggle is on by default.
// Closed for this visit with the × button. It is not a decision: the question comes back on the next visit until it is answered.
let lockDismissed = false;

function lockPromptHtml() {
  return `<div class="modal-wrap"><div class="modal card" role="dialog" aria-modal="true" aria-labelledby="lock-t">
    <button type="button" class="modal-close" data-action="lockLater" aria-label="Close and ask me again later">×</button>
    <h2 id="lock-t">Lock your data with a passphrase?</h2>
    <p>Your resumes and job descriptions stay in this browser. A passphrase scrambles them here, so someone else using this computer cannot read them.</p>
    <form id="lock-form" class="stack">
      <label class="switch-row">
        <span class="switch"><input type="checkbox" id="lock-toggle" data-change="gateLock" checked><span class="track"></span></span>
        <span><strong>Lock my data with a passphrase</strong> <span class="hint">(recommended to turn on)</span><br><span class="hint">We cannot recover a forgotten passphrase.</span></span>
      </label>
      <div id="lock-fields" class="stack">
        <label>Passphrase (8 characters or more)<input name="pass" type="password" autocomplete="new-password" minlength="8" required></label>
        <label>Type it again<input name="pass2" type="password" autocomplete="new-password" minlength="8" required></label>
      </div>
      <p class="hint" id="gate-err" role="alert"></p>
      <div class="row end gap"><button class="btn primary" type="submit" id="gate-submit">Set passphrase</button></div>
      <p class="hint">You can change this later in Settings.</p>
    </form></div></div>`;
}

function lockScreen() {
  return `<main class="gate"><div class="card gate-card">
    <div class="gate-mark">${MARK}</div>
    <h1>Unlock Shortgrain</h1>
    <p class="lead">Enter your passphrase to open your saved data on this device.</p>
    <form id="unlock-form" class="stack">
      <label>Passphrase<input name="pass" type="password" autocomplete="current-password" required></label>
      <p class="hint" id="gate-err" role="alert"></p>
      <div class="row gap wrap"><button class="btn primary" type="submit">Unlock</button><button class="btn danger" type="button" data-action="forgotPassphrase">Forgot it? Clear all data</button></div>
    </form></div></main>`;
}

async function onGateSubmit(e) {
  const f = e.target;
  const err = document.getElementById('gate-err');
  e.preventDefault();
  try {
    if (f.id === 'lock-form' && !document.getElementById('lock-toggle')?.checked) {
      await S.skipPassphrase();
      route();
      return;
    }
    const pass = f.elements.namedItem('pass').value;
    if (f.id === 'lock-form') {
      if (f.elements.namedItem('pass2').value !== pass) { err.textContent = 'The two passphrases do not match.'; return; }
      if (pass.length < 8) { err.textContent = 'Use at least 8 characters.'; return; }
      await S.setPassphrase(pass);
    } else {
      await S.unlock(pass);
    }
    route();
  } catch {
    err.textContent = f.id === 'unlock-form' ? 'That passphrase does not open this data. Try again.' : 'Could not set the passphrase. Try again.';
  }
}

// Setup screen: the passphrase lock is on by default. Turning it off reveals a plain "continue" path instead.
changes.gateLock = (el) => {
  const on = el.checked;
  const fields = document.getElementById('lock-fields');
  if (fields) fields.hidden = !on;
  fields?.querySelectorAll('input').forEach((i) => { i.required = on; i.disabled = !on; });
  const btn = document.getElementById('gate-submit');
  if (btn) btn.textContent = on ? 'Set passphrase' : 'Continue without a lock';
  const err = document.getElementById('gate-err');
  if (err) err.textContent = '';
};

let lastPath = null;

export function render() {
  const app = document.getElementById('app');
  const st = S.status.value;
  if (st === 'loading') { app.innerHTML = '<p class="center">Loading…</p>'; return; }
  if (st === 'locked') { app.innerHTML = lockScreen(); return; }
  const path = location.hash.replace(/^#/, '') || '/';
  const hit = routes.find(([re]) => re.test(path));
  const [, page] = hit || routes[0];
  const m = hit ? path.match(hit[0]) : null;
  const current = path.startsWith('/settings') ? 'settings' : path.startsWith('/privacy') ? 'privacy' : '';
  const body = page(m, { ui, S: S.get(), rankings });
  const top = path === '/' ? '' : header(current);
  const changed = path !== lastPath;
  lastPath = path;
  // Page changes cross-fade with the View Transitions API where supported. Elsewhere the entrance animation runs.
  const useTransition = changed && !!document.startViewTransition && !prefersReducedMotion() && !document.documentElement.classList.contains('lite');
  const paint = () => {
    app.className = changed && !useTransition ? 'page-enter' : '';
    app.innerHTML = `${top}<main id="main" tabindex="-1">${body}</main>${siteFooter()}`;
    // Ask about the passphrase once, after the role is chosen, never on the landing page.
    const cur = S.get();
    const onLanding = (location.hash.replace(/^#/, '') || '/') === '/';
    if (cur && cur.mode && !cur.settings.lockAsked && !lockDismissed && !onLanding) app.insertAdjacentHTML('beforeend', lockPromptHtml());
    afterRender(app, changed);
    const flash = ui.flash;
    if (flash) { ui.flash = ''; toast(flash); }
  };
  if (useTransition) document.startViewTransition(paint);
  else paint();
}

function route() {
  render();
  document.getElementById('main')?.focus({ preventScroll: true });
}

export async function setMode(mode) {
  S.update((s) => { s.mode = mode; });
  location.hash = modeHome(mode);
}

export function boot() {
  S.boot();
  initMotion();
  // Opening the app again goes straight to the mode the user picked last time.
  const first = S.status.value === 'ready' && !location.hash && S.get().mode;
  if (first) history.replaceState(null, '', modeHome(S.get().mode));
  S.subscribe(() => { if (S.status.value === 'ready') render(); });
  window.addEventListener('hashchange', () => route());
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const fn = actions[el.dataset.action];
    // Checkboxes keep their native toggle, so only buttons and links skip the default action.
    if (fn) { if (el.tagName !== 'INPUT') e.preventDefault(); Promise.resolve(fn(el, e)).catch((err) => toast(err.message || 'Something went wrong.')); }
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (el && changes[el.dataset.change]) Promise.resolve(changes[el.dataset.change](e.target, e)).catch((err) => toast(err.message));
  });
  document.addEventListener('submit', (e) => {
    if (e.target.id === 'lock-form' || e.target.id === 'unlock-form') { onGateSubmit(e); return; }
    const name = e.target.dataset.submit;
    if (name && actions['submit:' + name]) { e.preventDefault(); Promise.resolve(actions['submit:' + name](e.target, e)).catch((err) => toast(err.message)); }
  });
  // Pages with live text fields register input handlers here.
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input]');
    if (el && actions['input:' + el.dataset.input]) actions['input:' + el.dataset.input](el, e);
  });
  route();
}

// App-level actions shared by the gate screens and the mode switch.
register({
  setMode: (el) => setMode(el.dataset.mode),
  pick: (el) => setMode(el.dataset.mode),
  skipPassphrase: async () => { await S.skipPassphrase(); render(); },
  // × on the pop-up: not now. Data stays unlocked until the question is answered, and Settings shows the lock as off.
  lockLater: () => { lockDismissed = true; S.update((s) => { s.settings.passphraseOn = false; }); render(); },
  forgotPassphrase: async () => {
    const ok = await confirmDialog({ title: 'Clear all data?', body: 'Without the passphrase, saved data cannot be opened. Clearing removes it from this browser.', okLabel: 'Clear all data', danger: true });
    if (ok) { await S.clearAll(); render(); }
  },
});

export { esc };
