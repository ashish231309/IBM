// App state with local persistence. One object holds everything the user has entered.
// It is saved to this browser after each change. With a passphrase set, it is encrypted at rest.
import { DEFAULT_WEIGHTS } from './core/match.js';
import { emptyProfile } from './core/builder.js';
import * as store from './core/store.js';

const listeners = new Set();
export const status = { value: 'loading' }; // loading | locked | ready
let state = null;
let key = null;
let salt = null;
let saveTimer = null;

export function defaults() {
  return {
    v: 1,
    mode: null, // 'recruiter' | 'candidate'
    privacySeen: false,
    settings: {
      blindMode: true, // recruiter default: hide names and filenames
      passphraseOn: true, // recommended
      lockAsked: false, // true once the user has answered the passphrase question after picking a role
      weights: { ...DEFAULT_WEIGHTS },
      hardFilter: false,
      meaningMatch: false, // optional: match skills by meaning with a small in-browser model (downloads once)
      ai: { enabled: false, apiKey: '', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    },
    jobs: [], // { id, title, text, analysis, edits: { addMust, addNice, remove } }
    activeJobId: null,
    candidates: [], // { id, filename, sizeKB, redacted, years, degrees, skills, addedAt }
    me: { resume: '', resumeFile: '', job: '', jobAnalysis: null, savedAt: null },
    builder: { profile: emptyProfile(), decisions: {}, savedAt: null },
  };
}

export const get = () => state;
// True only while the lock is open, which is the only time the AI key can be saved.
export const hasKey = () => !!key;
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const notify = () => listeners.forEach((fn) => fn());

// Mutate and save. Keep this synchronous so the UI never sees a half-written state.
export function update(fn) {
  fn(state);
  notify();
  scheduleSave();
}

export function boot() {
  const stored = store.readStored();
  if (!stored) { state = defaults(); status.value = 'ready'; return; }
  if (stored.enc) { state = null; status.value = 'locked'; return; }
  state = mergeDefaults(stored.state);
  // The passphrase question is asked after a role is picked (see app.js), not here.
  status.value = 'ready';
}

function mergeDefaults(s) {
  const d = defaults();
  return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}), ai: { ...d.settings.ai, ...(s.settings?.ai || {}) }, weights: { ...d.settings.weights, ...(s.settings?.weights || {}) } }, me: { ...d.me, ...(s.me || {}) }, builder: { ...d.builder, ...(s.builder || {}), profile: { ...d.builder.profile, ...(s.builder?.profile || {}) } } };
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { write().catch(() => {}); }, 250);
}

async function write() {
  if (!state) return;
  state.lastSaved = new Date().toISOString();
  if (state.settings.passphraseOn && key) {
    store.writeStored(await store.encryptState(state, key, salt));
  } else {
    // Without the passphrase lock, the AI key is never written to storage.
    const copy = { ...state, settings: { ...state.settings, ai: { ...state.settings.ai, apiKey: '' } } };
    store.writeStored({ v: 1, enc: false, state: copy });
  }
}

export async function unlock(passphrase) {
  const stored = store.readStored();
  const out = await store.decryptState(stored, passphrase); // throws if wrong
  state = mergeDefaults(out.state);
  key = out.key;
  salt = out.salt;
  status.value = 'ready';
  notify();
}

// Turn the lock on with a new passphrase.
export async function setPassphrase(passphrase) {
  salt = store.newSalt();
  key = await store.deriveKey(passphrase, salt);
  state = state || defaults();
  state.settings.passphraseOn = true;
  state.settings.lockAsked = true;
  status.value = 'ready';
  await write();
  notify();
}

export async function skipPassphrase() {
  key = null;
  salt = null;
  state = state || defaults();
  state.settings.passphraseOn = false;
  state.settings.lockAsked = true;
  status.value = 'ready';
  await write();
  notify();
}

// Turn the passphrase off: data becomes plain text in this browser.
export async function turnOffPassphrase() {
  key = null;
  salt = null;
  update((s) => { s.settings.passphraseOn = false; s.settings.ai = { ...s.settings.ai, apiKey: '', enabled: false }; });
  await write();
}

export async function clearAll() {
  if (saveTimer) clearTimeout(saveTimer);
  store.clearStored();
  state = defaults();
  key = null;
  salt = null;
  status.value = 'ready';
  notify();
}

export function storedKB() {
  const raw = localStorage.getItem('shortgrain.v1') || '';
  return Math.max(1, Math.round(raw.length / 1024));
}
