import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encryptState, decryptState, deriveKey, newSalt } from '../src/core/store.js';
import { buildPrompt, askAssistant } from '../src/core/llm.js';

test('encrypted state round-trips with the right passphrase', async () => {
  const salt = newSalt();
  const key = await deriveKey('correct horse', salt);
  const blob = await encryptState({ hello: 'world', resume: 'Asha' }, key, salt);
  assert.ok(!JSON.stringify(blob).includes('Asha'), 'ciphertext must not contain plain text');
  const out = await decryptState(blob, 'correct horse');
  assert.deepEqual(out.state, { hello: 'world', resume: 'Asha' });
});

test('a wrong passphrase cannot open the data', async () => {
  const salt = newSalt();
  const key = await deriveKey('correct horse', salt);
  const blob = await encryptState({ a: 1 }, key, salt);
  await assert.rejects(decryptState(blob, 'wrong passphrase'));
});

test('AI prompt holds facts only: no name, email, phone or resume text', () => {
  const p = buildPrompt({ jobTitle: 'Analyst', missingSkills: ['SQL'], years: 3, degrees: ['MBA'] });
  assert.ok(p.includes('SQL') && p.includes('Analyst'));
  assert.ok(!/@|\+91|resume text/i.test(p));
});

test('without a key the AI helper makes no request and returns null', async () => {
  assert.equal(await askAssistant({ baseUrl: 'https://example.invalid/v1', apiKey: '', prompt: 'x' }), null);
});
