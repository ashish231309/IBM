// Browser embedding model, loaded only when the user turns on meaning matching.
// The model file is fetched once from the Hugging Face hub and cached by the browser.
// Resume text is never sent: the model runs in this browser. Vectors are kept in memory only.
export const MODEL_ID = 'Xenova/bge-small-en-v1.5';
const BATCH = 32;
// The ONNX runtime files are bundled with this site, so the runtime never comes from a CDN.
// Only the model file itself comes from the Hugging Face hub.
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';

let loading = null;
const cache = new Map(); // text -> Float32Array. Memory only, cleared on reload.
const CACHE_LIMIT = 20000;

// Loads the model once. If loading fails, the next call tries again.
export function loadEmbedder(onStatus = () => {}) {
  if (!loading) {
    loading = (async () => {
      onStatus('Loading the meaning model. The first load downloads it once.');
      const { pipeline, env } = await import('@huggingface/transformers');
      env.backends.onnx.wasm.wasmPaths = { wasm: ortWasm, mjs: ortMjs };
      const extractor = await pipeline('feature-extraction', MODEL_ID, {
        dtype: 'q8',
        progress_callback: (p) => { if (p.status === 'progress' && p.file?.endsWith('.onnx')) onStatus(`Downloading the meaning model: ${Math.round(p.progress || 0)}%`); },
      });
      onStatus('Meaning model ready.');
      return async (texts) => {
        const out = new Array(texts.length);
        const missing = [];
        texts.forEach((t, i) => { const hit = cache.get(t); if (hit) out[i] = hit; else missing.push(i); });
        for (let b = 0; b < missing.length; b += BATCH) {
          const idx = missing.slice(b, b + BATCH);
          const res = await extractor(idx.map((i) => texts[i]), { pooling: 'cls', normalize: true });
          const dims = res.dims[res.dims.length - 1];
          idx.forEach((i, k) => {
            const v = Float32Array.from(res.data.subarray(k * dims, (k + 1) * dims));
            out[i] = v;
            if (cache.size < CACHE_LIMIT) cache.set(texts[i], v);
          });
        }
        return out;
      };
    })().catch((e) => { loading = null; throw e; });
  }
  return loading;
}
