// Optional AI tip through the user's own API key. The request goes straight from the browser to the
// provider the user chose. The prompt holds only facts: job title, missing skills, years, degrees.
// No name, no contact details, no resume text. Any failure returns null so the rule-based tip stays.
export function buildPrompt(facts) {
  return [
    `Job title: ${facts.jobTitle || 'not given'}.`,
    `Skills asked for but not listed: ${(facts.missingSkills || []).join(', ') || 'none'}.`,
    `Years of experience: ${facts.years ?? 'unknown'}.`,
    `Degrees listed: ${(facts.degrees || []).join(', ') || 'none'}.`,
    'Write one short, specific tip (under 40 words) to improve this resume for the job.',
    'Never suggest adding a skill, job, or degree that the person has not listed. Say "only if you have used it".',
  ].join('\n');
}

export async function askAssistant({ baseUrl, apiKey, model, prompt, timeoutMs = 12000 }) {
  if (!apiKey || !baseUrl) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        temperature: 0.3,
        max_tokens: 120,
        messages: [
          { role: 'system', content: 'You give short, honest resume tips. You never invent experience.' },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    return typeof text === 'string' && text.trim() ? text.trim().slice(0, 400) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Asks for a JSON object. Returns the parsed object, or null on any failure, timeout or bad JSON.
export async function askJSON({ baseUrl, apiKey, model, system, prompt, timeoutMs = 12000, fetchImpl = globalThis.fetch }) {
  if (!apiKey || !baseUrl) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        temperature: 0,
        max_tokens: 400,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== 'string') return null;
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < start) return null;
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
