import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// The inbox in the Mini App (E08-T05; ADR-025 D7; backend ADR-085), the Mini App's only notification channel (no Web
// Push there), on the build with the zmp-sdk stand-in at 360 px: sign in with Zalo, open "Hộp thư" from the account bar,
// page through, mark messages read, and turn the promotions opt-in on.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') testInfo.consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.addInitScript((cluster) => {
    if (!localStorage.getItem('mnd-market.cluster')) localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 }));
    window.__zaloStandIn = { accessToken: 'zat_lan', phoneToken: 'pht_900000123' };
  }, EHOME3);
  await serveMiniApp(page, testInfo.offOrigin, BUILDS.zaloStandIn.www);
  await serveMockApi(page, testInfo.api);
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  expect(testInfo.consoleErrors).toEqual([]);
});

test('signed in with Zalo: the inbox from the account bar, next page, read marks, and the promotions opt-in', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/sign-in?returnTo=%2F`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  const bar = page.locator('.app-bar');
  await bar.getByText('Tài khoản', { exact: true }).click();
  await bar.getByRole('link', { name: /^Hộp thư/ }).click();

  await expect(page).toHaveURL(`${BASE}/inbox`);
  const rows = page.getByRole('list', { name: 'Thông báo' }).getByRole('listitem');
  await expect(rows).toHaveCount(20);
  await expect(page.getByText('Bạn có 17 thông báo chưa đọc')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('inbox.png'), fullPage: true });

  await page.getByRole('button', { name: 'Xem thêm' }).click();
  await expect(rows).toHaveCount(25);
  await page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }).click();
  await expect(page.getByText('Bạn đã đọc hết thông báo')).toBeVisible();

  const promotions = page.getByRole('checkbox', { name: 'Nhận thông báo khuyến mãi' });
  await expect(promotions).not.toBeChecked();
  // Server-confirmed control: the box changes only when the PUT answers, so click and await the state (never check()).
  await promotions.click();
  await expect(promotions).toBeChecked();
  await expect.poll(() => testInfo.api.some((c) => c.method === 'PUT' && c.path.endsWith('/me/notification-preferences'))).toBe(true);
});
