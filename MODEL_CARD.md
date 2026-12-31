# Model card: Shortgrain AI features

Last updated: 2026-12-27

## What runs, and where

| Feature | Model | Where it runs | Data sent |
|---|---|---|---|
| Resume skill extraction (candidate import) | The provider and model the user chose, for example `gpt-4o-mini` by default | The provider, called from the user's browser with the user's key | Resume text with names, email addresses, phone numbers and links removed |
| Grounded rewrite of one resume line | Same as above | Same as above | The one line and the job title, plus up to 12 job keywords |
| AI tip (existing) | Same as above | Same as above | Job title, missing skills, years and degrees |
| Meaning matching (optional, off by default) | `bge-small-en-v1.5` | Browser. Runtime is bundled with the site. The model file is downloaded once from Hugging Face | Nothing from resumes leaves the browser. The download request carries no resume text |

No Shortgrain server is involved. Nothing is sent to hosted monitoring tools.

## Versions

- Extraction prompt: `extract-v1` (`src/core/prompts/extract.v1.js`).
- Rewrite prompt: `tailor-v1` (`src/core/prompts/tailor.v1.js`).
- Each change to a prompt gets a new version file, so the old one stays in Git history.

## Safeguards in the app

- An AI answer is used only if it has exactly the allowed fields and valid values. Anything else falls back to the rule-based method.
- Every extracted skill must appear in the resume text. Skills that do not are dropped and counted.
- A rewrite is shown only if it adds no number and no known skill that the original line lacks. If the job match score would fall, it is not shown.
- Every matched skill shown to a recruiter cites the resume line it was found in. A skill without a line is not shown as matched. Summary sentences such as "Has 2 of 3 must-have skills" are not cited.
- The AI key is saved only inside the passphrase lock. Turning the lock off clears it.
- Requests time out after 12 seconds, then the rule-based result is used.

## Known failure cases

- The rules miss skills that are not in the dictionary (164 skills today). The AI can find them, but may still miss some.
- The AI may misread a date or a degree. Years and degree are validated only for type and range, not for truth.
- A rewrite can change the meaning of a line while keeping every number and skill. The candidate must read it before accepting.
- Grounding checks numbers and dictionary skills only. It does not check company names, job titles or tools outside the dictionary.
- The score guard runs only when a job description is saved. Without one, a rewrite is checked for numbers and skills only.
- Meaning matching finds some skills written in other words, but it can also link unrelated lines. Matches are labelled "by meaning" and must be checked by the recruiter. The 0.85 threshold is not yet calibrated.
- Vectors are kept in memory only. No fallback model (all-MiniLM-L6-v2) is implemented.

## Measured quality

Not yet measured. The repository has no hand-labelled resumes. The script `scripts/eval-extraction.mjs` reports results once they are added (see `eval/README.md`). Results from the 70 synthetic resumes are not used here because their labels come from the same code that scores them.

## Who is affected

Candidates who import a resume or rewrite a line with AI turned on. Recruiters are not affected by these features yet.
