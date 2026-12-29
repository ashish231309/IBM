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

Heavy libraries (PDF reading, DOCX reading, PDF and DOCX writing) load only when used, so the first page loads quickly on low-end laptops. The main bundle is about 110 KB before gzip (about 36 KB gzipped), plus about 18 KB of CSS.

## Privacy

- No server receives your files. The app makes no network requests except the optional AI call to a provider you choose.
- Recruiter mode stores redacted resume text only. Raw contact details are not kept.
- Candidate mode stores your own resume on your device so it survives a closed tab.
- Clear all data is in Settings. The privacy notice is at `#/privacy` in the app.

Scores support human judgment. They do not make hiring decisions.

## Tests

`npm test` runs the unit tests in `tests/` with Node's built-in test runner. They cover redaction, date-range years, JD splitting, scoring order and bounds, the hard filter, ATS checks, advice wording, builder guardrails, the bias check, encryption round trip, and the AI prompt contents.

Test data used for manual and evaluation work is synthetic. It is kept outside the repository.

## Planned

Not built yet. These decisions are recorded so they are not lost.

### AI features (all optional, all with a fallback to the rules)

1. **LLM-based extraction.** An AI reads the whole resume and fills in a fixed form, for example `{ "skills": [...], "years": 3, "degree": null }`. The app checks that only allowed fields are present and that values are valid. If the answer is broken, it uses the current rules. Evaluation: compare both methods on about 30 resumes labelled by hand, and count the mistakes.
2. **Grounded tailoring.** The AI rewrites one resume bullet for a job. The app accepts a rewrite only if every fact in it appears in the original (for example "200" and "candidates"). A rewrite with a new tool or number is rejected. The candidate accepts or rejects each bullet separately.
3. **Semantic matching.** An embedding model finds phrases with similar meaning ("talent acquisition" and "led recruiters"). It runs only when the keyword match is weak. Measured by precision@5: of the top five candidates, how many a person also rates as good fits.
4. **Explanations with citations.** Every reason shown to a recruiter points to the resume line that supports it, for example `Excel: found in "used MS Excel to track hiring"`. Reasons are built by code from facts the scorer already has. Any AI-written reason must name its source line, and a reason without a source is dropped.

### Models

- **Embedding model:** try `bge-small-en-v1.5` first (384-dimensional vectors, about 34 MB quantized). If it is too slow on a low-end laptop, use `all-MiniLM-L6-v2` (about 23 MB quantized). Size and speed must be measured before we commit.
- The model runs in the browser and is downloaded once, then cached. It runs when a resume is saved, not on every keystroke.
- Vectors come from resume text, so they are stored inside the encrypted state with everything else.
- **LLM:** the provider the user chooses, through the user's own key.

### Where the work runs

- The browser does reading, scoring, export and the embedding model. No server is needed.
- The AI work (features 1, 2 and 4) goes from the browser straight to the chosen provider. The app waits up to 12 seconds, then falls back to the rules.
- No rented servers. A server would receive resumes, which breaks the privacy statement.

### LLMOps (light)

- **Versioned prompts:** each prompt is a file in the repo with a version number, so changes can be traced and undone.
- **Evaluation script:** on every prompt or model change, it runs the labelled resumes and prints the results. A change that lowers accuracy is reverted.
- **Guardrail counts:** rejected bullets are counted locally. Nothing is sent out.
- **Model card:** a short document listing the model, the date, known failure cases and what data is sent.
- No hosted monitoring tools, because they would send resume text to a third party.

### Before these ship

- The privacy text must change. Right now the app says nothing is uploaded and that there are no network requests. That stops being true once a model download or an AI call exists. The README and the privacy page need updating.
- The evaluation needs about 30 resumes labelled by a person. The 70 synthetic resumes in the test data are labelled by the same code that scores them, so they cannot prove accuracy.
- Open decision: where the user's AI key is stored. Encrypted with the passphrase, or in plain browser storage when no passphrase is set.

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
