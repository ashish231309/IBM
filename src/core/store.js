// Local persistence. Data stays in this browser (localStorage). When a passphrase is set, the
// whole state is encrypted with AES-GCM. The key comes from PBKDF2 (SHA-256) and is held in memory only.
const KEY = 'shortgrain.v1';
const ITER = 150000;

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function readStored() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export function writeStored(obj) {
  localStorage.setItem(KEY, JSON.stringify(obj));
}

export function clearStored() {
  localStorage.removeItem(KEY);
}

export async function deriveKey(passphrase, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptState(state, key, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(state)));
  return { v: 1, enc: true, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

// Returns the state, or throws if the passphrase is wrong.
export async function decryptState(blob, passphrase) {
  const key = await deriveKey(passphrase, unb64(blob.salt));
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) }, key, unb64(blob.ct));
  return { state: JSON.parse(dec.decode(pt)), key, salt: unb64(blob.salt) };
}

export const newSalt = () => crypto.getRandomValues(new Uint8Array(16));
