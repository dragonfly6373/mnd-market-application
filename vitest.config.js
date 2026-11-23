import { defineConfig } from 'vitest/config';

// Root test run (E01-T01). Scripts and packages run in Node; each app is its own project with the
// environment and setup files from its vite.config.js (E01-T05).
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          include: ['scripts/**/*.test.js', 'packages/*/src/**/*.test.{js,jsx}'],
        },
      },
      'apps/*/vite.config.js',
    ],
  },
});
