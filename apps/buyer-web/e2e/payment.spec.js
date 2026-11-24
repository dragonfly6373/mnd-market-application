import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// The payment screen without a session (E02-T07, ADR-007 D6): after a reload the buyer is signed out
// (ADR-004 D5), signs in through the real oidc-client-ts and the stand-in issuer, and comes back to the order.
// The mock's settled order `order_mock_paid` was confirmed by the stall.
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

test('signed out on the payment screen → sign in → back on the confirmed order', async ({ page }, testInfo) => {
  await page.goto('/orders/order_mock_paid/payment');
  const main = page.getByRole('region', { name: 'Thanh toán đơn hàng' });
  await expect(main.getByText('Đăng nhập để xem đơn hàng')).toBeVisible();
  expect(testInfo.api.some((c) => c.path.includes('/orders/'))).toBe(false);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);

  await main.getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/orders\/order_mock_paid\/payment$/);
  await expect(page.getByText('Gian hàng đã xác nhận nhận tiền')).toBeVisible();
  await expect(page.getByText('Đơn hàng #1001')).toBeVisible();
  // A confirmed order needs no instructions, so the payee is never requested.
  expect(testInfo.api.some((c) => c.path.includes('payment-instructions'))).toBe(false);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('payment-captured.png'), fullPage: true });
});
