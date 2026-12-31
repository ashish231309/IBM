import * as S from '../state.js';
import { render } from '../app.js';
import { register, ui } from '../registry.js';
import { esc, confirmDialog, toast } from '../ui/dom.js';

export function settingsPage() {
  const s = S.get();
  const ai = s.settings.ai;
  const kb = S.storedKB();
  const saved = s.lastSaved ? new Date(s.lastSaved).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'not yet';
  return `<div class="page narrow">
    <h1>Settings</h1>

    <section class="card stack" aria-labelledby="s-pass">
      <h2 id="s-pass">Passphrase</h2>
      <p>A passphrase scrambles your saved data in this browser. Without it, anyone using this computer can open the data.</p>
      <label class="switch-row">
        <span class="switch"><input type="checkbox" data-change="passphraseToggle" ${S.hasKey() ? 'checked' : ''} aria-describedby="pass-h"><span class="track"></span></span>
        <span><strong>Lock my data with a passphrase</strong> <span class="hint">(recommended to turn on)</span><br><span id="pass-h" class="hint">We cannot recover a forgotten passphrase.</span></span>
      </label>
      ${S.hasKey() ? '' : `<form class="stack" data-submit="setPass">
        <label>New passphrase (8 characters or more)<input name="pass" type="password" minlength="8" required autocomplete="new-password"></label>
        <label>Type it again<input name="pass2" type="password" minlength="8" required autocomplete="new-password"></label>
        <div><button class="btn primary" type="submit">Turn on passphrase</button></div>
      </form>`}
    </section>

    <section class="card stack" aria-labelledby="s-ai">
      <h2 id="s-ai">Optional AI tips</h2>
      <p>Tips work without a key. With your own key, the AI features send data straight from this browser to the provider you choose: a tip request sends the job title, missing skills, years and degrees; importing with AI sends your resume text with names and contact details removed; rewriting a line sends that one line. Each AI reply is checked in this browser before you see it. Never your name or contact details. Resume text.</p>
      <form class="stack" data-submit="saveAi">
        <a class="keylink" href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">Create an API key (opens the provider's site)</a>
        <label>API key<input name="apiKey" type="password" autocomplete="off" value="${esc(ai.apiKey)}" placeholder="Paste your key"></label>
        <label>Provider base URL (OpenAI-compatible)<input name="baseUrl" type="url" value="${esc(ai.baseUrl)}"></label>
        <label>Model<input name="model" type="text" value="${esc(ai.model)}"></label>
        <label class="check"><input type="checkbox" name="enabled" ${ai.enabled ? 'checked' : ''}> Use AI tips when a key is saved</label>
        <div class="row gap wrap"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-action="removeKey">Remove key</button></div>
      </form>
      <p class="hint">Local counts, never sent: AI rewrites shown ${s.aiStats?.shown || 0}, blocked by the checks ${s.aiStats?.blocked || 0}, fell back to rules ${s.aiStats?.fallbacks || 0}.</p>
      <p class="hint">${S.hasKey() ? 'The key is stored in this browser, inside the passphrase lock. It is never shown to other people or sent anywhere except your chosen provider.' : 'A key can be saved only while the passphrase lock is on. Turn it on above, then save the key.'}</p>
    </section>

    <section class="card stack" aria-labelledby="s-rec">
      <h2 id="s-rec">Recruiter defaults</h2>
      <label class="switch-row">
        <span class="switch"><input type="checkbox" data-change="blindDefault" ${s.settings.blindMode ? 'checked' : ''}><span class="track"></span></span>
        <span><strong>Blind mode on by default</strong><br><span class="hint">Hides names and filenames, and shows anonymous labels such as Candidate A.</span></span>
      </label>
      <label class="switch-row">
        <span class="switch"><input type="checkbox" data-change="meaningToggle" ${s.settings.meaningMatch ? 'checked' : ''} aria-describedby="mm-h"><span class="track"></span></span>
        <span><strong>Match skills by meaning (optional)</strong><br><span id="mm-h" class="hint">Finds a skill written in other words, such as "led recruiters" for "talent acquisition". The first use downloads a runtime file (about 28 MB) from this site and one model file from Hugging Face. Resume text is not sent anywhere; the model runs in this browser. Every match shows the line it came from. Keyword matching is used when this is off.</span></span>
      </label>
    </section>

    <section class="card stack" aria-labelledby="s-data">
      <h2 id="s-data">Your data</h2>
      <p>Stored on this device: about ${kb} KB. Last saved: ${esc(saved)}.</p>
      <div class="row gap wrap">
        <a class="btn" href="#/recruiter">Recruiter mode</a>
        <a class="btn" href="#/candidate">Candidate mode</a>
        <button class="btn danger" data-action="clearAll">Clear all data</button>
      </div>
      <p class="hint">Clearing removes resumes, job descriptions, settings and your AI key from this browser. This cannot be undone.</p>
    </section>
  </div>`;
}

register({
  'submit:setPass': async (form) => {
    const p = form.pass.value;
    if (p !== form.pass2.value) { toast('The two passphrases do not match.'); return; }
    await S.setPassphrase(p);
    toast('Passphrase is on. Your data is now locked on this device.');
    render();
  },
  'submit:saveAi': (form) => {
    const f = form;
    if (f.apiKey.value.trim() && !S.hasKey()) {
      toast('Turn on the passphrase lock first. An AI key is saved only inside the lock.');
      return;
    }
    S.update((s) => {
      s.settings.ai = {
        apiKey: f.apiKey.value.trim(),
        baseUrl: f.baseUrl.value.trim() || 'https://api.openai.com/v1',
        model: f.model.value.trim() || 'gpt-4o-mini',
        enabled: f.enabled.checked,
      };
    });
    toast('Saved.');
  },
  removeKey: () => {
    S.update((s) => { s.settings.ai = { ...s.settings.ai, apiKey: '', enabled: false }; });
    toast('AI key removed.');
  },
  clearAll: async () => {
    const ok = await confirmDialog({ title: 'Clear all data?', body: 'This removes resumes, job descriptions, settings and your AI key from this browser. It cannot be undone.', okLabel: 'Clear all data', danger: true });
    if (!ok) return;
    await S.clearAll();
    ui.results = null;
    ui.resultsKey = '';
    location.hash = '#/';
    render();
  },
}, {
  passphraseToggle: async (el) => {
    if (el.checked) { render(); return; } // shows the set-passphrase form
    const ok = await confirmDialog({ title: 'Turn off the passphrase?', body: 'Your data will be stored without the passphrase lock. Anyone using this computer could open it.', okLabel: 'Turn off', danger: true });
    if (!ok) { el.checked = true; return; }
    await S.turnOffPassphrase();
    toast('Passphrase is off.');
    render();
  },
  blindDefault: (el) => { S.update((s) => { s.settings.blindMode = el.checked; }); },
  meaningToggle: (el) => { S.update((s) => { s.settings.meaningMatch = el.checked; }); },
});
