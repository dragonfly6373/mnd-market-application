import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// My bookings in the Mini App at 360 px (E05-T05, ADR-017 D8, D10) on the build with the zmp-sdk stand-in: sign in with
// Zalo, open "Lịch đặt của tôi" from the account bar, switch to "Đã qua", page through, open the order. The mock seeds
// 26 bookings around its clock, which the page shares (fixed time).
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
// An order with no seller rating yet answers 404, by the built contract (E03-T03); Chromium names only the status.
const EXPECTED_404 = (message) => / 404 /.test(message.text()) && /\/api\/(orders\/[^/]+\/seller-rating|local-market\/stalls\?storeId=st_mock_closed)$/.test(message.location().url);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !EXPECTED_404(message)) testInfo.consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.addInitScript((cluster) => {
    if (!localStorage.getItem('mnd-market.cluster')) localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 }));
    window.__zaloStandIn = { accessToken: 'zat_lan', phoneToken: 'pht_900000123' };
  }, EHOME3);
  await page.clock.setFixedTime(LUNCH);
  await serveMiniApp(page, testInfo.offOrigin, BUILDS.zaloStandIn.www);
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  expect(testInfo.consoleErrors).toEqual([]);
});

test('signed in with Zalo: my bookings from the account bar, past, the next page, and the order', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/sign-in?returnTo=%2F`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  const bar = page.locator('.app-bar');
  await bar.getByText('Tài khoản', { exact: true }).click();
  await bar.getByRole('link', { name: 'Lịch đặt của tôi' }).click();

  await expect(page).toHaveURL(`${BASE}/bookings`);
  const rows = page.getByRole('list', { name: 'Lịch đặt' }).getByRole('listitem');
  await expect(rows).toHaveCount(13);
  await expect(rows.first()).toContainText('Sân cầu lông 1 giờ');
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

  await page.getByRole('button', { name: 'Sắp tới' }).click();
  await rows.first().getByRole('link').click();
  await expect(page).toHaveURL(`${BASE}/orders/order_mock_past_1`);
});
