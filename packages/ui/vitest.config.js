import { defineConfig } from 'vitest/config';

// @mnd-market/ui runs its own jsdom project (ADR-002 D5); the root vitest.config.js lists it.
export default defineConfig({
  test: {
    name: 'ui',
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
    setupFiles: ['src/testing/setup.js'],
    restoreMocks: true,
    unstubGlobals: true,
  },
});
