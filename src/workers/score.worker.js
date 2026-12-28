// Runs scoring off the main thread, so large batches never freeze the page.
import { scoreBatch } from '../core/match.js';

self.onmessage = ({ data }) => {
  try {
    const results = scoreBatch(data.payload);
    self.postMessage({ id: data.id, results });
  } catch (err) {
    self.postMessage({ id: data.id, error: String(err && err.message ? err.message : err) });
  }
};
