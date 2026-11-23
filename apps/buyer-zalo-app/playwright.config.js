import { defineConfig, devices } from '@playwright/test';

// Browser checks (e2e/) of the production Mini App build in Chromium at a 360 px phone. There is no web
// server: e2e/zalo-host.js serves www/ the way Zalo does (a host page under /zapps/<APP_ID> that loads the
// files listed in www/app-config.json). global-setup.js builds www/ first.
export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  globalSetup: './e2e/global-setup.js',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
  projects: [
    { name: 'phone-360', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  ],
});
