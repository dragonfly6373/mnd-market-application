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
// An order with no seller rating yet answers 404, by the built contract (E03-T03).
const EXPECTED_404 = (message) => / 404 /.test(message.text()) && /\/api\/(local-market\/stalls\?storeId=st_mock_closed|orders\/[^/]+\/seller-rating)$/.test(message.location().url);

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
  await bar.getByText('Tài khoản', { exact: true }).click();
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

  await bar.getByText('Tài khoản', { exact: true }).click();
  await bar.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page.getByText('Đăng nhập để xem đơn hàng')).toBeVisible();
  await expect(page.getByText('Giao tận nơi: Block A2, 04.12')).toHaveCount(0);
  const stored = await page.evaluate(() => Object.values(localStorage).join('\n'));
  expect(stored).not.toMatch(/Block A2|04\.12|order_mock/);
});

test('contact via Zalo: the stall screen opens a chat with no message, the order detail with its number (E02-T11)', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/stalls/stl_mock_evening`);
  await page.getByRole('button', { name: 'Liên hệ qua Zalo' }).click();
  await expect.poll(() => page.evaluate(() => window.__zaloStandIn.chats ?? [])).toEqual([{ type: 'user', id: 'zl_mock_8841027' }]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

  await page.goto(`${BASE}/sign-in?returnTo=%2Forders%2Forder_mock_past_2`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Đơn hàng #902' })).toBeVisible();
  await page.getByRole('button', { name: 'Liên hệ qua Zalo' }).click();
  await expect.poll(() => page.evaluate(() => window.__zaloStandIn.chats.at(-1))).toEqual({ type: 'user', id: 'zl_mock_8841027', message: 'Đơn hàng #902' });
  expect(await axeViolations(page)).toEqual([]);

  // Outside Zalo the chat cannot open: the buyer is told, and the ID never reaches the page.
  await page.evaluate(() => (window.__zaloStandIn.chatFails = true));
  await page.getByRole('button', { name: 'Liên hệ qua Zalo' }).click();
  await expect(page.getByRole('alert')).toHaveText('Không mở được Zalo. Vui lòng thử lại.');
  expect(await page.content()).not.toContain('zl_mock_');
  await page.screenshot({ path: testInfo.outputPath('order-contact.png'), fullPage: true });
});

// E03-T03 (ADR-015 D4): rate the seller of a completed delivery at 360 px, edit it, withdraw it.
test('seller rating: a completed order can be rated, edited and withdrawn', async ({ page }, testInfo) => {
  // The session lives in memory: sign in with the order as returnTo, never reload after signing in.
  await page.goto(`${BASE}/sign-in?returnTo=%2Forders%2Forder_mock_past_1`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  const block = page.getByRole('region', { name: 'Đánh giá quán' });
  await expect(block.getByText('Tốc độ giao hàng')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await block.getByRole('radio', { name: '5 sao' }).first().check();
  await block.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(block.getByRole('button', { name: 'Sửa' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('seller-rating.png'), fullPage: true });
  await block.getByRole('button', { name: 'Sửa' }).click();
  await block.getByRole('radio', { name: '3 sao' }).first().check();
  await block.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(block.getByText('3 trên 5')).toBeVisible();
  await block.getByRole('button', { name: 'Xóa đánh giá' }).click();
  await page.getByRole('dialog', { name: 'Xóa đánh giá quán?' }).getByRole('button', { name: 'Xóa đánh giá' }).click();
  await expect(block.getByRole('button', { name: 'Gửi đánh giá' })).toBeVisible();
});

// E03-T04 (ADR-015 D5): review a delivered line at 360 px, edit it, withdraw it.
test('line review: a delivered line can be reviewed, edited and withdrawn', async ({ page }, testInfo) => {
  // The session lives in memory: sign in with the order as returnTo, never reload after signing in.
  await page.goto(`${BASE}/sign-in?returnTo=%2Forders%2Forder_mock_past_1`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await page.getByRole('button', { name: /^Viết đánh giá cho / }).click();
  const form = page.getByRole('form', { name: /^Đánh giá / });
  await form.getByRole('radio', { name: '4 sao' }).check();
  await form.getByLabel('Nội dung').fill('Món ngon, giao đúng giờ.');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await form.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(page.getByText('Món ngon, giao đúng giờ.')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('line-review.png'), fullPage: true });
  await page.getByRole('button', { name: /^Xóa đánh giá / }).click();
  await page.getByRole('dialog', { name: 'Xóa đánh giá món?' }).getByRole('button', { name: 'Xóa đánh giá' }).click();
  await expect(page.getByRole('button', { name: /^Viết đánh giá cho / })).toBeVisible();
});
