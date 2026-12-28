// Landing: what Shortgrain is, who it is for, why it matters, and the one next step (choose a role).
export function landing() {
  return `<section class="hero" aria-labelledby="hero-h">
    <div class="hero-main">
      <p class="kicker">Shortgrain · resume scoring that runs in your browser</p>
      <h1 id="hero-h">Rank resumes against a job, or check your own, without uploading them anywhere.</h1>
      <p class="lead">Shortgrain is a free tool for two people: recruiters sorting a batch of applicants, and job seekers checking how a resume reads to applicant tracking software (ATS).</p>
      <dl class="facts">
        <div><dt>What</dt><dd>Batch ranking with the reasons for every score, a job match, ATS checks and a one-page resume builder.</dd></div>
        <div><dt>Who</dt><dd>Recruiters hiring for a role, and candidates preparing an application.</dd></div>
        <div><dt>Why</dt><dd>Your files stay on this device. Blind mode hides names by default, and a bias check tests the scoring.</dd></div>
      </dl>
    </div>
    <div class="hero-next">
      <p class="step-label">Next step</p>
      <h2>Which are you?</h2>
      <p class="hint">Pick a role. You can switch later, and nothing is lost.</p>
      <div class="choice">
        <button class="block" data-action="pick" data-mode="recruiter">
          <span class="tag">Recruiter</span>
          <h2>I'm hiring</h2>
          <p>Upload a batch of resumes, rank them against one job and see why each one scored as it did.</p>
        </button>
        <button class="block" data-action="pick" data-mode="candidate">
          <span class="tag">Candidate</span>
          <h2>I'm job hunting</h2>
          <p>Check your resume for ATS problems, see how well it matches a job, and build a clean PDF or Word file.</p>
        </button>
      </div>
      <p class="note">Tips work without a key. An optional AI key adds extra suggestions.</p>
    </div>
    <p class="foot"><a href="#/settings">Settings</a> · <a href="#/privacy">Privacy notice</a></p>
  </section>`;
}
