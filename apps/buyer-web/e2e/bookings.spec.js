import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// My bookings (E05-T05, ADR-017 D8): signed out → sign in from the page's own link (the session lives in memory, so no
// reload after sign-in) → the upcoming bookings → "Đã qua" → the next page → one booking's order. The mock seeds 26
// bookings around the fixed clock: 13 upcoming, 13 past or ended. A booking with no live variant has no title.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
// An order with no seller rating yet answers 404, by the built contract (E03-T03).
const EXPECTED_404 = /^Failed to load resource: .* 404 .*\/api\/(orders\/[^/]+\/seller-rating|local-market\/stalls\?storeId=st_mock_closed)$/;

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => {
    const text = `${message.text()} ${message.location().url}`;
    if (message.type() === 'error' && !EXPECTED_404.test(text)) testInfo.consoleErrors.push(text);
  });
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

test('signed out on my bookings → sign in → upcoming, past, the next page, and the order', async ({ page }, testInfo) => {
  await page.goto('/bookings');
  const main = page.getByRole('region', { name: 'Lịch đặt của tôi' });
  await expect(main.getByText('Đăng nhập để xem lịch đặt')).toBeVisible();
  expect(testInfo.api.some((c) => c.path.includes('/booking/me/bookings'))).toBe(false);

  await main.getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/bookings$/);
  const rows = page.getByRole('list', { name: 'Lịch đặt' }).getByRole('listitem');
  await expect(rows).toHaveCount(13);
  await expect(rows.first()).toContainText('Sân cầu lông 1 giờ');
  await expect(rows.first()).toContainText('Đã xác nhận');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('bookings.png'), fullPage: true });

  // E13-T08: the QR ticket of the first confirmed booking (store R47); the token is drawn, not printed.
  await rows.first().getByRole('button', { name: /^Xem vé / }).click();
  await expect(rows.first().getByRole('img', { name: /^Mã QR vé vào cửa/ })).toBeVisible();
  await expect(rows.first()).not.toContainText('tk_');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await rows.first().getByRole('button', { name: /^Ẩn vé / }).click();

  await page.getByRole('button', { name: 'Đã qua' }).click();
  await expect(rows).toHaveCount(7);
  await page.getByRole('button', { name: 'Xem thêm' }).click();
  await expect(rows).toHaveCount(13);
  await expect(page.getByRole('button', { name: 'Xem thêm' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Sắp tới' }).click();
  await rows.first().getByRole('link').click();
  await expect(page).toHaveURL(/\/orders\/order_mock_past_1$/);
});

test('the account menu opens my bookings inside the app', async ({ page }) => {
  await page.goto('/sign-in?returnTo=%2F');
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await page.getByRole('banner').locator('summary').click();
  await page.getByRole('banner').getByRole('link', { name: 'Lịch đặt của tôi' }).click();
  await expect(page).toHaveURL(/\/bookings$/);
  await expect(page.getByRole('list', { name: 'Lịch đặt' }).getByRole('listitem')).toHaveCount(13);
});
