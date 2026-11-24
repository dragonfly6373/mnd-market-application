import { defineConfig, devices } from '@playwright/test';
import { E2E_CLIENT_ID, E2E_ISSUER } from './e2e/oidc-issuer.js';

// Browser checks (e2e/) against production builds served by `vite preview`, in Chromium, at a 360 px
// phone and a desktop width. Unit and component tests stay in Vitest (`yarn test`).
//
// Three builds, so local.env never changes what the checks see:
// - the storefront, with a placeholder key and a placeholder OIDC issuer (the checks never reach a backend
//   or a provider: e2e/oidc-issuer.js answers the issuer inside the browser);
// - no key, and a key that is not pk_: both must show only the configuration error (ADR-003 D2).
//   They go to node_modules/.cache, which git, ESLint, and the dependency check all skip.
const E2E_KEY = 'pk_e2e_placeholder';

const PHONE = { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

// Ports avoid Vite's defaults, so a running dev server is never reused by accident.
const STOREFRONT = { port: 5299, key: E2E_KEY };
const MISSING_KEY = { port: 5298, key: '', outDir: 'node_modules/.cache/e2e-missing-key', problem: 'missing-key' };
const INVALID_KEY = { port: 5297, key: 'sk_e2e_wrong_variable', outDir: 'node_modules/.cache/e2e-invalid-key', problem: 'invalid-key' };

function server({ port, key, outDir, oidc = false }) {
  const dir = outDir ? ` --outDir ${outDir}` : '';
  return {
    command: `npx vite build${dir} && npx vite preview${dir} --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    env: {
      VITE_API_BASE_URL: '/api',
      VITE_STOREFRONT_PUBLISHABLE_KEY: key,
      VITE_OIDC_ISSUER: oidc ? E2E_ISSUER : '',
      VITE_OIDC_CLIENT_ID: oidc ? E2E_CLIENT_ID : '',
    },
  };
}

const configProject = (name, build) => ({
  name,
  testMatch: /config\.spec\.js$/,
  metadata: { problem: build.problem, key: build.key },
  use: { ...PHONE, baseURL: `http://localhost:${build.port}` },
});

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${STOREFRONT.port}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'phone-360', testIgnore: /config\.spec\.js$/, use: PHONE },
    { name: 'desktop', testIgnore: /config\.spec\.js$/, use: { ...devices['Desktop Chrome'] } },
    configProject('missing-key-phone-360', MISSING_KEY),
    configProject('invalid-key-phone-360', INVALID_KEY),
  ],
  webServer: [server({ ...STOREFRONT, oidc: true }), server(MISSING_KEY), server(INVALID_KEY)],
});
