// Landing: what Shortgrain is, who it is for, why it matters, and the next step. A product preview shows the work.
export function landing() {
  return `<section class="hero" aria-labelledby="hero-h">
    <div class="hero-main">
      <p class="kicker">Shortgrain, resume scoring in your browser</p>
      <h1 id="hero-h">Rank resumes against a job, or check your own.</h1>
      <p class="lead">For recruiters sorting a batch of applicants, and for job seekers checking how a resume reads to applicant tracking software (ATS).</p>
      <dl class="facts">
        <div><dt>What</dt><dd>Batch ranking with the reasons for each score, a job match, ATS checks and a one-page resume builder.</dd></div>
        <div><dt>Who</dt><dd>Recruiters hiring for a role, and candidates preparing an application.</dd></div>
        <div><dt>Why</dt><dd>Files stay in this browser. Names are hidden by default in blind mode, and a bias check tests the scoring.</dd></div>
      </dl>
    </div>
    <div class="hero-side">
      <div class="choice" role="group" aria-label="Choose a role">
        <button class="block" data-action="pick" data-mode="recruiter">
          <span class="tag">Recruiter</span>
          <h2>I'm hiring</h2>
          <p>Upload resumes, rank them against one job and see the reasons for each score.</p>
        </button>
        <button class="block" data-action="pick" data-mode="candidate">
          <span class="tag">Candidate</span>
          <h2>I'm job hunting</h2>
          <p>Check your resume for ATS problems, see how well it matches a job, and build a PDF or Word file.</p>
        </button>
      </div>
      <div class="preview" aria-label="Example ranking">
        <div class="preview-head"><strong>Senior Recruiter</strong><span>3 resumes ranked</span></div>
        <div class="prev-row"><span class="who">Candidate A</span><span class="score hi" style="--v:88">88<small>/100</small></span><span class="why">3 of 3 must-haves: Excel, Recruitment, Interviewing</span></div>
        <div class="prev-row"><span class="who">Candidate B</span><span class="score mid" style="--v:61">61<small>/100</small></span><span class="why">2 of 3 must-haves. Missing Interviewing</span></div>
        <div class="prev-row"><span class="who">Candidate C</span><span class="score lo" style="--v:45">45<small>/100</small></span><span class="why">0 of 3 must-haves. Only Python matched</span></div>
      </div>
      <p class="note">Tips work without a key. An optional AI key adds extra suggestions.</p>
    </div>
    <p class="foot"><a href="#/settings">Settings</a> · <a href="#/privacy">Privacy notice</a></p>
  </section>`;
}
