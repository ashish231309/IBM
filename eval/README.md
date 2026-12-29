# Extraction evaluation

`scripts/eval-extraction.mjs` compares the rule-based skill finder with the AI extraction on resumes that a person has labelled by hand.

## Format

Put files in `eval/labelled/`. Each `.json` file is an array of cases:

```json
[
  { "id": "r001", "text": "full resume text, as it would be pasted", "skills": ["Excel", "Sourcing"] }
]
```

- `skills` is the list a person wrote by reading the resume. Use the same names as the skill list where possible. Aliases such as "MS Excel" are mapped to their canonical name when scored.
- Aim for about 30 resumes, from different roles and layouts.
- Do not use synthetic resumes for this. Their labels come from the same code that scores them, so the result would be circular.

## Run

```
node scripts/eval-extraction.mjs
SHORTGRAIN_AI_URL=https://api.openai.com/v1 SHORTGRAIN_AI_KEY=... node scripts/eval-extraction.mjs
```

The second line also runs the AI method. Every AI reply goes through the same validation as in the app, so a bad reply counts as a fallback to the rules.

## Status

No hand-labelled resumes are in the repository yet, so no accuracy figure has been measured.
