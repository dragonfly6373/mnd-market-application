import { defineConfig, devices } from '@playwright/test';
import { BUILDS } from './e2e/builds.js';

// Browser checks (e2e/) of production Mini App builds in Chromium at a 360 px phone. There is no web
// server: e2e/zalo-host.js serves a build the way Zalo does (a host page under /zapps/<APP_ID> that loads
// the files listed in its app-config.json). global-setup.js builds each entry of e2e/builds.js first.
const PHONE = { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

const configProject = (name, build) => ({ name, testMatch: /config\.spec\.js$/, metadata: build, use: PHONE });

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
    { name: 'phone-360', testIgnore: /config\.spec\.js$/, use: PHONE },
    configProject('missing-key-phone-360', BUILDS.missingKey),
    configProject('invalid-key-phone-360', BUILDS.invalidKey),
  ],
});
