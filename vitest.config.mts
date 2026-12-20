import { defineConfig } from 'vitest/config';

// One run from the repo root: the copied tests/ plus every analyzer test.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts', 'packages/*/src/**/*.test.ts'],
    environment: 'node',
  },
});
