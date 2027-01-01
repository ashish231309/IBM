# Shortgrain

Resume screening and candidate ranking that runs entirely in your browser. No server, no accounts, no database. Your files stay on your device.

Shortgrain has two modes, chosen on the landing page:

- **Recruiter (I'm hiring):** upload one resume or a batch, analyse a job description, rank candidates with an explained 0–100 fit score, compare two or three candidates, export CSV or JSON, and run a bias check. Blind mode is on by default: names and filenames are hidden and candidates appear as "Candidate A", "Candidate B" and so on.
- **Candidate (I'm job hunting):** ATS readiness checks, job match, tailoring coverage, rule-based tips, practice interview questions, and a one-page resume builder that exports PDF, DOCX, or both.

Everything runs on free tools. There is nothing to pay for to build, run, or host.

## Quick start

Requirements: Node.js 20.19 or newer (tested on Node 22).

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build      # static site in dist/
npm run preview    # serve dist/ locally
```

## How it works

| Layer | File | What it does |
|---|---|---|
| Extraction | `src/core/extract.js` | Redacts email, phone, links and personal-detail lines, removes the detected name, finds sections, skills, degrees, CGPA, and years from date ranges (overlaps counted once). |
| Skill dictionary | `src/core/skills.js` | About 160 technology, business and HR skills with aliases. Matched on word boundaries. |
| JD analysis | `src/core/jd.js` | Splits must-haves from nice-to-haves using section headings, reads minimum years and degree requirements. Recruiters can add or remove chips; edits sit on top of the automatic result. |
| Scoring | `src/core/match.js` | Fit score = weighted average of four 0–1 components: skills (must-haves 80%, nice-to-haves 20%), wording (TF-IDF cosine), experience, and education. Weights are adjustable. Optional hard filter moves candidates who miss a must-have to the bottom. Every score has a plain-language explanation. |
| ATS readiness | `src/core/ats.js` | Ten rule-based checks: contact details, standard headings, length, readable text, single-column layout, plain bullets, one date format. |
| Advice | `src/core/advice.js` | Rule-based tips and interview questions. Missing skills are phrased as "only if you have used it". Career gaps are never penalised. |
| Fairness | `src/core/fairness.js` | Bias check: adds a name, a pronoun swap, or a college change to each resume and reports the largest score change. The target is at most 2 points. |
| Builder | `src/core/builder.js` | Builds one column of plain text from what the user enters or imports. Job keywords the resume lacks are offered as questions. Nothing is added unless the user accepts it. |
| Export | `src/core/export.js` | PDF (jsPDF) shrinks the font from 10.5 to 8.5 pt to fit one page, and refuses to export if it still does not fit. DOCX (docx) uses the same lines. |
| Optional AI tip | `src/core/llm.js` | Off by default. With the user's own key, one short tip is requested from an OpenAI-compatible endpoint. Only facts are sent (job title, missing skills, years, degrees). Any failure falls back to the rule-based tip. |
| Storage | `src/core/store.js`, `src/state.js` | Saved in localStorage. With the passphrase lock on (default), the whole state is encrypted with AES-GCM, using a key from PBKDF2-SHA-256 (150,000 iterations). The key stays in memory. |
| Scoring worker | `src/workers/score.worker.js`, `src/scoring.js` | Runs scoring off the main thread, so large batches do not freeze the page. Falls back to the main thread where workers are unavailable. |
| Motion | `src/motion.js` | Smooth scrolling with Lenis, spotlight and magnetic hover (mouse only), scroll reveal, count-up numbers, reading progress bar, cross-fade between pages where supported. A frame-time check turns the heavier extras off on slow machines (class `lite`). Reduced-motion users get none of it. |
| UI | `src/app.js`, `src/pages/*.js`, `src/styles.css` | Hash-based routing, no framework. The colour-block design uses a deep green base, off-white, lime, coral, and 2px outlines. |

Heavy libraries (PDF reading, DOCX reading, PDF and DOCX writing) load only when used, so the first page loads quickly on slower devices. The main bundle is about 110 KB before gzip (about 36 KB gzipped), plus about 18 KB of CSS.

## Privacy

- No server receives your files. The app makes no network requests except the optional AI calls to a provider you choose, with your own key, and the one-time download of the meaning model (runtime from this site, model file from Hugging Face), which carries no resume text.
- Recruiter mode stores each resume's redacted text, used for scoring, and its name, email address, phone number and links, read at upload. The contact details are shown when blind mode is off and are always included in exports. Everything is stored only in the browser, and encrypted when the passphrase lock is on. Resumes added before this change have no name or contact details.
- Candidate mode stores your own resume on your device so it survives a closed tab.
- Clear all data is in Settings. The privacy notice is at `#/privacy` in the app.

Scores support human judgment. They do not make hiring decisions.

## Tests

`npm test` runs the unit tests in `tests/` with Node's built-in test runner. They cover redaction, date-range years, JD splitting, scoring order and bounds, the hard filter, ATS checks, advice wording, builder guardrails, the bias check, encryption round trip, and the AI prompt contents.

Test data used for manual and evaluation work is synthetic. It is kept outside the repository.

## AI features

Every AI feature is optional. Without a key, the app works on rules and offline. The key is saved only inside the passphrase lock. The privacy notice (`#/privacy` in the app) lists what is sent and when.

**Built**
- **Skill extraction on import** (candidate builder). The AI fills in a fixed form. The app checks the form and keeps only skills that appear in the resume. Otherwise the rules are used.
- **Grounded rewrites** (candidate builder). One line at a time. The rewrite is shown only if it adds no number or known skill, and the job match does not fall. The candidate accepts or rejects it.
- **Citations** (recruiter detail). Every matched skill shows the resume line it was found in. A skill without a line is not shown as matched.
- **Matching by meaning** (optional switch in Settings, off by default). Uses `bge-small-en-v1.5` in the browser to find skills written in other words, only for skills the keyword check missed. Each such match is labelled "by meaning" and cites its line. The model loads on first use. If it cannot load, keyword matching is used and the user is told.
- **Local guardrail counts** in Settings. Never sent anywhere.
- **Evaluation script and format** (`scripts/eval-extraction.mjs`, `eval/README.md`). No hand-labelled resumes yet, so no accuracy figure exists.
- **Versioned prompts** in `src/core/prompts/`.

**Not built yet**
- Accuracy figures for meaning matching and extraction. The similarity threshold (0.85) is a starting value and must be calibrated on the hand-labelled set.
- Vectors are kept in memory only, by decision. Saving a large batch's vectors would exceed browser storage limits, and they are cheap to recompute. They are cleared on reload.
- The MiniLM fallback model is deliberately not built yet. It waits for the test of bge-small-en-v1.5 on a real machine.
- Meaning matching runs on the page, so a large batch can be slow. Moving it to a worker is the next step.
- Skill extraction for recruiter batches.
- Hand-labelled evaluation set (about 30 resumes, written by a person).

## Known limits

- Scores are explainable rules, not a trained model. They rank wording and skills; they do not measure ability.
- Image-only (scanned) PDFs have no text layer and cannot be read. The app says so.
- The in-browser sentence-embedding matcher is not in this build. Matching uses TF-IDF plus the skill rules.
- The AI tip uses an OpenAI-compatible API. Provider choice is the user's.
- Screenshots are added after the first browser capture of the deployed app.

## Repository layout

```
index.html            entry page
src/                  application code (see table above)
tests/                unit tests
public/favicon.svg    app icon
```
