import { defineConfig, devices } from '@playwright/test';

// Browser checks (e2e/) against the production build served by `vite preview`, in Chromium, at a 360 px
// phone and a desktop width. Unit and component tests stay in Vitest (`yarn test`).
const PORT = 5299; // not Vite's default, so a running dev server is never reused by accident

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'phone-360', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    // The checks never reach a backend; force the default API path whatever local.env says.
    env: { VITE_API_BASE_URL: '/api' },
  },
});
