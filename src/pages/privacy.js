import * as S from '../state.js';
import { register } from '../registry.js';
import { modeHome } from '../app.js';

export function privacyPage() {
  const s = S.get();
  return `<div class="page narrow">
    <h1>Privacy notice</h1>
    <p class="lead">Plain language. Short version: your files stay on this device.</p>
    <section class="card stack">
      <h2>1. What we store</h2>
      <p>Resumes, job descriptions, your settings and any AI key you add. All of it is saved in this browser only. There are no accounts, and nothing is uploaded to a Shortgrain server. For each resume in recruiter mode, the original text is kept, including names and contact details, so that blind mode can be turned off. Scores use the redacted text only.</p>
      <p>Two other downloads are optional. If you turn on "Match skills by meaning", your browser fetches a runtime file from this site and one model file from Hugging Face the first time. Those requests carry no resume text. The model then runs in your browser.</p>
    </section>
    <section class="card stack">
      <h2>2. What recruiters see</h2>
      <p>With blind mode on (the default), candidates appear only as labels such as Candidate A. Names, filenames and contact details are hidden. Scores are calculated from the redacted text, where names, email addresses, phone numbers, links and personal-detail lines such as date of birth or marital status are removed.</p>
      <p>With blind mode off, the candidate page shows the name, email address, phone number and links, and the full original resume, including any personal-detail lines.</p>
    </section>
    <section class="card stack">
      <h2>3. Optional AI key</h2>
      <p>If you add a key, AI requests go straight from your browser to the provider you chose, and nowhere else. A tip sends only the job title, missing skills, years and degrees. Importing with AI sends your resume text with names, email addresses, phone numbers and links removed. Rewriting a line sends that one line and the job title. Every AI reply is checked in your browser before you see it. The key is saved only inside the passphrase lock. Without a key, everything runs on rules and works offline.
    </section>
    <section class="card stack">
      <h2>4. Scores support judgment</h2>
      <p>Scores show how well a resume matches a job description. They support human judgment. They do not make hiring decisions, and they do not measure a person's worth.</p>
    </section>
    <section class="card stack">
      <h2>5. Deleting your data</h2>
      <p>Use Settings, then Clear all data. This removes everything in this browser. Turn on the passphrase lock to protect the data while it is stored.</p>
    </section>
    <div class="row end"><button class="btn primary" data-action="gotIt">Got it</button></div>
  </div>`;
}

register({
  gotIt: () => {
    const s = S.get();
    if (!s.privacySeen) S.update((x) => { x.privacySeen = true; });
    location.hash = s.mode ? modeHome(s.mode) : '#/';
  },
});
