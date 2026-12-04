import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { E2E_ID_TOKEN_SUBJECT, serveOidcIssuer } from './oidc-issuer.js';

// Web sign-in (E02-T05, ADR-004) on the production build with the real oidc-client-ts: the stand-in issuer
// answers the provider, and /api/auth/login and /api/me/customer are answered as the built backend does.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const LOGIN = { state: 'AUTHENTICATED', authIdentityId: 'aid_e2e', provider: 'oidc', challengeToken: null, sessionToken: null, sessionExpiresAt: null, deviceToken: 'dev_e2e_secret', phoneVerificationRequired: true };

async function serveAuth(page, testInfo, login) {
  testInfo.auth = [];
  await page.route(/\/api\/(auth\/login|me\/customer)$/, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    testInfo.auth.push({ path, authorization: request.headers().authorization ?? null, body: request.postDataJSON() });
    const data = path.endsWith('/auth/login') ? login : { id: 'cus_e2e', email: 'buyer@e2e.test', phone: null };
    await route.fulfill({ status: path.endsWith('/me/customer') ? 201 : 200, json: { data, meta: null, errors: [] } });
  });
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  testInfo.console = [];
  page.on('console', (message) => {
    testInfo.console.push(message.text());
    if (message.type() === 'error') testInfo.consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await page.addInitScript((cluster) => {
    if (!localStorage.getItem('mnd-market.cluster')) localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 }));
  }, EHOME3);
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  testInfo.issuer = await serveOidcIssuer(page);
  // Every value written to localStorage or sessionStorage, across the redirects (ADR-004 D4).
  testInfo.storageWrites = [];
  await page.exposeFunction('__recordStorageWrite', (key, value) => testInfo.storageWrites.push({ key, value }));
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function recordSetItem(key, value) {
      window.__recordStorageWrite(String(key), String(value));
      return setItem.call(this, key, value);
    };
  });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.consoleErrors).toEqual([]);
});

const storage = (page) => page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));

test('from a stall: sign in through the issuer, back on the stall, signed in, nothing kept but memory', async ({ page }, testInfo) => {
  await serveAuth(page, testInfo, LOGIN);
  await page.goto('/stalls/stl_mock_lunch');
  await expect(page.getByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeVisible();
  await page.getByRole('link', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Fstalls%2Fstl_mock_lunch$/);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('sign-in.png'), fullPage: true });

  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeVisible();
  await expect(page).toHaveURL(/\/stalls\/stl_mock_lunch$/);
  await expect(page.getByText('Tài khoản', { exact: true })).toBeVisible();

  // The provider saw a public client with PKCE (S256) and the callback route; no client secret exists.
  const authorize = testInfo.issuer.requests.find((r) => r.kind === 'authorize').params;
  expect(authorize).toMatchObject({ response_type: 'code', code_challenge_method: 'S256', scope: 'openid email', redirect_uri: expect.stringMatching(/\/auth\/callback$/) });
  const [idToken] = testInfo.issuer.tokens;
  expect(testInfo.auth.map((c) => [c.path, c.authorization])).toEqual([
    ['/api/auth/login', null],
    ['/api/me/customer', `Bearer ${idToken}`],
  ]);
  expect(testInfo.auth[0].body).toEqual({ idToken });

  // Nothing outlives the page: no token, code, device token, or PKCE state in storage, the URL, or the console.
  const { local, session } = await storage(page);
  expect(Object.keys(local).filter((k) => !k.startsWith('mnd-market.cluster'))).toEqual([]);
  expect(Object.keys(session)).toEqual([]);
  const everything = JSON.stringify({ local, session, url: page.url(), console: testInfo.console, writes: testInfo.storageWrites });
  // The only sign-in writes are the library's request state, under its prefix.
  expect([...new Set(testInfo.storageWrites.map((w) => w.key).filter((k) => !k.startsWith('mnd-market.cluster')))].every((k) => k.startsWith('mnd-market.oidc.'))).toBe(true);
  for (const secret of [idToken, E2E_ID_TOKEN_SUBJECT, 'dev_e2e_secret', 'code-1', 'buyer@e2e.test']) expect(everything).not.toContain(secret);
  await page.screenshot({ path: testInfo.outputPath('signed-in-stall.png'), fullPage: true });

  // A reload ends the session (ADR-004 D5).
  await page.reload();
  await expect(page.getByRole('link', { name: 'Đăng nhập' })).toBeVisible();
});

test('an account that needs the device check is explained, without a session', async ({ page }, testInfo) => {
  await serveAuth(page, testInfo, { ...LOGIN, state: 'DEVICE_VERIFICATION_PENDING', challengeToken: 'challenge_e2e_secret', deviceToken: null, phoneVerificationRequired: false });
  await page.goto('/sign-in');
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page.getByText('Tài khoản này cần xác minh thêm')).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/callback$/);
  expect(testInfo.auth.map((c) => c.path)).toEqual(['/api/auth/login']);
  await expect(page.getByRole('link', { name: 'Đăng nhập' })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  expect(JSON.stringify(await storage(page))).not.toContain('challenge_e2e_secret');
});
