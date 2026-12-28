// Landing: two cards. The chosen mode becomes the default on the next open.
export function landing() {
  return `<section class="hero">
    <p class="kicker">Shortgrain</p>
    <h1>Let's check your resume.</h1>
    <p class="lead">Tips work without a key. Add an AI key only if you want extra suggestions.</p>
    <div class="choice">
      <button class="block lime" data-action="pick" data-mode="recruiter">
        <span class="tag">Recruiter</span>
        <h2>I'm hiring</h2>
        <p>Rank many resumes against one job. Every score comes with its reasons.</p>
      </button>
      <button class="block coral" data-action="pick" data-mode="candidate">
        <span class="tag">Candidate</span>
        <h2>I'm job hunting</h2>
        <p>Check ATS readiness and job match. Get tips and build a one-page resume.</p>
      </button>
    </div>
    <p class="note">Your file stays on this device. You can switch mode at any time without losing data.</p>
    <p class="foot"><a href="#/settings">Settings</a> · <a href="#/privacy">Privacy notice</a></p>
  </section>`;
}
