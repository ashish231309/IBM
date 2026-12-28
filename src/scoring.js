// Scoring client. Uses the Web Worker when available and falls back to the same code on the main thread.
import { scoreBatch } from './core/match.js';

let worker = null;
let seq = 0;
const pending = new Map();

function getWorker() {
  if (worker !== null) return worker;
  try {
    worker = new Worker(new URL('./workers/score.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const p = pending.get(data.id);
      if (!p) return;
      pending.delete(data.id);
      if (data.error) p.reject(new Error(data.error));
      else p.resolve(data.results);
    };
    worker.onerror = (e) => {
      for (const p of pending.values()) p.reject(new Error(e.message || 'Worker failed'));
      pending.clear();
    };
  } catch {
    worker = false;
  }
  return worker;
}

export function scoreAsync(payload) {
  const w = getWorker();
  if (!w) return Promise.resolve(scoreBatch(payload));
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    w.postMessage({ id, payload });
  });
}
