import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// The account page and the wallet screen (E12-T02; ADR-034 D2) against the mock of the built `GET /me/wallet`: signed out → sign in
// → the balance on the account page → the wallet screen. The mock wallet opens at 200.000 đ.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await serveOidcIssuer(page);
  await page.route(/\/api\/(auth\/login|me\/customer)$/, (route) => {
    const login = route.request().url().endsWith('/auth/login');
    const data = login ? { state: 'AUTHENTICATED', authIdentityId: 'aid_e2e', provider: 'oidc', sessionToken: null, deviceToken: null, phoneVerificationRequired: true } : { id: 'cus_e2e' };
    return route.fulfill({ status: login ? 200 : 201, json: { data, meta: null, errors: [] } });
  });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.consoleErrors).toEqual([]);
});

test('signed out → sign in → account page with the wallet balance → wallet screen', async ({ page }, testInfo) => {
  await page.goto('/account');
  expect(testInfo.api.some((c) => c.path.includes('/me/wallet'))).toBe(false);
  await page.getByRole('region', { name: 'Tài khoản của tôi' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/account$/);

  const entry = page.getByRole('region', { name: 'Ví của tôi' });
  await expect(entry.getByText(/200\.000/)).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('account.png'), fullPage: true });

  await entry.getByRole('link', { name: 'Xem ví' }).click();
  await expect(page).toHaveURL(/\/account\/wallet$/);
  await expect(page.getByText('Có thể dùng khi thanh toán')).toBeVisible();
  await expect(page.getByText(/200\.000/).first()).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});
