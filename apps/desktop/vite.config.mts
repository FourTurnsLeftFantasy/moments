import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// The renderer is always served from http://localhost (never file://) so the
// embedded YouTube player receives a Referer header. See BUILD_PLAN.md.
export default defineConfig({
  plugins: [react()],
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
  },
  // Prepared up front so the dev server never reloads the page mid-test to do it.
  optimizeDeps: {
    include: ['vosk-browser', '@huggingface/transformers'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
