import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Order returns in the Mini App (E09-T04; ADR-029) against the return mock that follows the built store routes, at 360 px: sign in with
// Zalo, request a return, see it listed and cancel it; a closed window is explained; an inspected return shows its refund.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
// Matched by the failing request's URL: here Chromium's message names only the status.
// An order with no seller rating yet answers 404, by the built contract (E03-T03).
const EXPECTED_404 = (message) => (/ 404 /.test(message.text()) && /\/api\/(local-market\/stalls\?storeId=st_mock_closed|orders\/[^/]+\/seller-rating)$/.test(message.location().url)) || (/ 409 /.test(message.text()) && /\/api\/me\/orders\/order_mock_past_9\/returns$/.test(message.location().url));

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


async function signInAndOpenList(page) {
  await page.goto(`${BASE}/sign-in?returnTo=%2F`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  const bar = page.locator('.app-bar');
  await bar.getByText('Tài khoản', { exact: true }).click();
  await bar.getByRole('link', { name: 'Đơn hàng của tôi' }).click();
}

const openOrder = (page, orderId) => page.getByRole('list', { name: 'Đơn hàng' }).locator(`a[href="/zapps/${APP_ID}/orders/${orderId}"]`).click();

test('order returns: request, see the list, cancel while nothing was inspected', async ({ page }, testInfo) => {
  await signInAndOpenList(page);
  await openOrder(page, 'order_mock_past_1');

  const section = page.getByRole('region', { name: 'Trả hàng' });
  await expect(section.getByText(/trong 7 ngày kể từ ngày nhận hàng/)).toBeVisible();
  await section.getByRole('button', { name: 'Yêu cầu trả hàng' }).click();
  await section.getByLabel(/^Số lượng trả:/).fill('1');
  await section.getByLabel(/^Lý do trả/).selectOption('retrsn_damaged');
  await section.getByLabel(/^Ghi chú/).fill('Hộp bị móp');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await section.getByRole('button', { name: 'Gửi yêu cầu trả hàng' }).click();
  await expect(section.getByText('Đã gửi yêu cầu')).toBeVisible();
  expect(testInfo.api.some((c) => c.method === 'POST' && c.path.endsWith('/me/orders/order_mock_past_1/returns'))).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('returns.png'), fullPage: true });
  expect(await axeViolations(page)).toEqual([]);

  await section.getByRole('button', { name: /^Hủy yêu cầu trả hàng/ }).click();
  await page.getByRole('dialog', { name: 'Hủy yêu cầu trả hàng?' }).getByRole('button', { name: 'Hủy yêu cầu' }).click();
  await expect(section.getByText('Đã hủy')).toBeVisible();
  await expect(section.getByRole('button', { name: /^Hủy yêu cầu trả hàng/ })).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('order returns: a closed window is explained, and an inspected return shows its refund', async ({ page }) => {
  await signInAndOpenList(page);
  await openOrder(page, 'order_mock_past_9');
  let section = page.getByRole('region', { name: 'Trả hàng' });
  await section.getByRole('button', { name: 'Yêu cầu trả hàng' }).click();
  await section.getByLabel(/^Số lượng trả:/).fill('1');
  await section.getByRole('button', { name: 'Gửi yêu cầu trả hàng' }).click();
  await expect(section.getByRole('alert')).toContainText('Đã quá 7 ngày');
  await expect(section.getByRole('button', { name: 'Yêu cầu trả hàng' })).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);

  await page.locator('.page__back').click();
  await openOrder(page, 'order_mock_past_8');
  section = page.getByRole('region', { name: 'Trả hàng' });
  await expect(section.getByText('Đã nhận hàng trả')).toBeVisible();
  await expect(section.getByText(/Đã hoàn 45\.000/)).toBeVisible();
  await expect(section.getByRole('button', { name: /^Hủy yêu cầu trả hàng/ })).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

// E13-T01 (ADR-035 D1): the order list shows the return of a completed order, at phone width too (the projects of the config).
test('order list: a completed order shows its return and the status', async ({ page }) => {
  await signInAndOpenList(page);
  const row = page.getByRole('list', { name: 'Đơn hàng' }).locator(`a[href="/zapps/${APP_ID}/orders/order_mock_past_8"]`);
  await expect(row.getByText('Đã nhận hàng trả', { exact: true })).toBeVisible();
  await expect(row.getByText(/^Yêu cầu trả hàng #/)).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});
