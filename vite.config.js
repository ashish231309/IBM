import { defineConfig } from 'vite';

// base './' keeps asset paths relative, so the build works on any static host, including GitHub Pages sub-paths.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    outDir: 'dist',
  },
  worker: { format: 'es' },
  // allowedHosts: true lets the sandbox preview proxy reach the dev server under its own host name.
  server: { host: '0.0.0.0', port: 5173, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 4173, allowedHosts: true },
});
