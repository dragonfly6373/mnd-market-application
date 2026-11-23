import { defineConfig } from 'vitest/config';

// Root test run (E01-T01). Scripts and the non-React packages run in Node; @mnd-market/ui and each app
// are their own jsdom projects, read from their config files (E01-T05, ADR-002 D5).
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          include: ['scripts/**/*.test.js', 'packages/*/src/**/*.test.{js,jsx}'],
          exclude: ['packages/ui/**', '**/node_modules/**'],
        },
      },
      'packages/ui/vitest.config.js',
      'apps/*/vite.config.js',
    ],
  },
});
