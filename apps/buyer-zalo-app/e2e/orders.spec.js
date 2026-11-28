import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// My orders in the Mini App (E02-T29; ADR-003 D5) on the build with the zmp-sdk stand-in, at 360 px: sign in with
// Zalo, open "Đơn hàng của tôi" from the account bar, page through, open an order, and sign out. The order mock
// seeds orders of `st_mock_closed`, a store that is not a stall, whose stall lookup is a 404 by design.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
// Matched by the failing request's URL: here Chromium's message names only the status.
const EXPECTED_404 = (message) => / 404 /.test(message.text()) && /\/api\/local-market\/stalls\?storeId=st_mock_closed$/.test(message.location().url);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error' && !EXPECTED_404(message)) testInfo.consoleErrors.push(text);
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

test('signed in with Zalo: the order list from the account bar, the next page, one order, then sign-out', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/sign-in?returnTo=%2F`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  const bar = page.locator('.app-bar');
  await bar.getByText('Tài khoản').click();
  await bar.getByRole('link', { name: 'Đơn hàng của tôi' }).click();

  await expect(page).toHaveURL(`${BASE}/orders`);
  const list = page.getByRole('list', { name: 'Đơn hàng' });
  await expect(list.getByRole('link')).toHaveCount(20);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('orders.png'), fullPage: true });
  await page.getByRole('button', { name: 'Xem thêm' }).click();
  await expect(list.getByRole('link')).toHaveCount(24);

  await list.locator(`a[href="/zapps/${APP_ID}/orders/order_mock_paid"]`).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Đơn hàng #1001' })).toBeVisible();
  await expect(page.getByText('Giao tận nơi: Block A2, 04.12')).toBeVisible();
  // The dish name is the line's productTitle, not the variant title the backend sends as `title` (backend ADR-066 D4).
  await expect(page.getByRole('region', { name: 'Món đã đặt' }).getByRole('listitem')).toHaveText([/^Cơm gà xối mỡ2 × /]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('order-detail.png'), fullPage: true });

  await bar.getByText('Tài khoản').click();
  await bar.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page.getByText('Đăng nhập để xem đơn hàng')).toBeVisible();
  await expect(page.getByText('Giao tận nơi: Block A2, 04.12')).toHaveCount(0);
  const stored = await page.evaluate(() => Object.values(localStorage).join('\n'));
  expect(stored).not.toMatch(/Block A2|04\.12|order_mock/);
});
