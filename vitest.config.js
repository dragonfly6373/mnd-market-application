import { defineConfig } from 'vitest/config';

// Root test run (E01-T01). Each workspace adds its own project config (environment, setup files)
// as it is created; root scripts are tested here directly.
export default defineConfig({
  test: {
    include: ['scripts/**/*.test.js', 'apps/*/src/**/*.test.{js,jsx}', 'packages/*/src/**/*.test.{js,jsx}'],
  },
});
