// Prompt version 1 for AI extraction. Changing this text means a new version file, so changes can be traced.
export const EXTRACT_PROMPT = {
  version: 'extract-v1',
  system: 'You read a resume and report facts. You reply with JSON only. You never add anything the resume does not say.',
  build: (redactedResume) => [
    'Return one JSON object with exactly these keys:',
    '"skills": array of skill names, copied as written in the resume (maximum 60).',
    '"years": whole number of years of work experience, or null if not stated.',
    '"degree": the highest degree as written in the resume, or null.',
    'Use only text from the resume. Do not guess.',
    '',
    'Resume:',
    redactedResume,
  ].join('\n'),
};
