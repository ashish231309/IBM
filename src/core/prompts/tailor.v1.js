// Prompt version 1 for grounded tailoring of one resume bullet.
export const TAILOR_PROMPT = {
  version: 'tailor-v1',
  system: 'You rewrite one resume bullet for a job. You keep every fact already in the bullet. You never add a skill, tool, number, employer or job title. You reply with JSON only: {"rewrite": "..."}.',
  build: ({ bullet, jobTitle, keywords }) => [
    `Job: ${jobTitle || 'not given'}.`,
    `Keywords the job asks for: ${keywords.join(', ') || 'none'}.`,
    `Bullet: ${bullet}`,
    'Rewrite the bullet so it fits the job. Keep it under 30 words. Use only facts from the bullet.',
  ].join('\n'),
};
