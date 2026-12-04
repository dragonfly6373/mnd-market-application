import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Order chat in the Mini App (E08-T04; ADR-025 D6) against the chat mock that follows the built R39 contract (backend ADR-084; E08-T06)
// at 360 px: sign in with Zalo, open an order, start the conversation, send, and report the stall's reply.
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

test('order chat: start, send, the stall reply, and a report', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/sign-in?returnTo=%2F`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  const bar = page.locator('.app-bar');
  await bar.getByText('Tài khoản', { exact: true }).click();
  await bar.getByRole('link', { name: 'Đơn hàng của tôi' }).click();
  await page.getByRole('list', { name: 'Đơn hàng' }).locator(`a[href="/zapps/${APP_ID}/orders/order_mock_paid"]`).click();

  const chat = page.getByRole('region', { name: 'Trò chuyện với gian hàng' });
  await expect(chat.getByText(/được lưu 90 ngày sau khi đơn hàng đóng/)).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await chat.getByRole('button', { name: 'Bắt đầu trò chuyện' }).click();
  await chat.getByRole('textbox', { name: 'Tin nhắn' }).fill('Cho mình hỏi giờ giao');
  await chat.getByRole('button', { name: 'Gửi' }).click();
  await expect(chat.getByRole('list', { name: 'Tin nhắn' }).getByRole('listitem')).toHaveCount(2);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath('chat.png'), fullPage: true });

  await chat.getByRole('button', { name: /^Báo cáo tin nhắn của gian hàng/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Báo cáo tin nhắn' });
  await dialog.getByRole('radio', { name: 'Spam hoặc quảng cáo' }).check();
  await dialog.getByRole('button', { name: 'Gửi báo cáo' }).click();
  await expect(dialog).toBeHidden();
  await expect(chat.getByText('Đã báo cáo')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
});

test('order chat history: the newest page first, older messages on request through the cursor', async ({ page }, testInfo) => {
  // The app reads 100 messages at a time; the stub is asked for 2 so that a third message is on an older page.
  await page.route(/\/api\/me\/conversations\/[^/]+\/messages\?/, (route) => route.fallback({ url: route.request().url().replace('limit=100', 'limit=2') }));
  await page.goto(`${BASE}/sign-in?returnTo=%2F`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  const bar = page.locator('.app-bar');
  await bar.getByText('Tài khoản', { exact: true }).click();
  await bar.getByRole('link', { name: 'Đơn hàng của tôi' }).click();
  await page.getByRole('list', { name: 'Đơn hàng' }).locator(`a[href="/zapps/${APP_ID}/orders/order_mock_paid"]`).click();

  const chat = page.getByRole('region', { name: 'Trò chuyện với gian hàng' });
  await chat.getByRole('button', { name: 'Bắt đầu trò chuyện' }).click();
  const box = chat.getByRole('textbox', { name: 'Tin nhắn' });
  const messages = chat.getByRole('list', { name: 'Tin nhắn' }).getByRole('listitem');
  await box.fill('Một');
  await chat.getByRole('button', { name: 'Gửi' }).click();
  await expect(messages).toHaveCount(2);
  await expect(box).toHaveValue('');
  await expect(chat.getByRole('button', { name: 'Xem tin nhắn cũ hơn' })).toHaveCount(0);
  await box.fill('Hai');
  await chat.getByRole('button', { name: 'Gửi' }).click();

  const older = chat.getByRole('button', { name: 'Xem tin nhắn cũ hơn' });
  await expect(older).toBeVisible();
  await expect(messages).toHaveCount(2);
  await expect(chat.getByText('Một', { exact: true })).toHaveCount(0);
  const reads = () => testInfo.api.filter((c) => c.method === 'GET' && /\/messages\?/.test(c.path));
  await expect.poll(() => reads().length).toBeGreaterThan(0);
  expect(reads().every((c) => c.path.includes('limit=2') && !c.path.includes('cursor='))).toBe(true);

  await older.click();
  await expect(messages).toHaveCount(3);
  await expect(messages.first()).toContainText('Một');
  await expect(older).toHaveCount(0);
  await expect.poll(() => reads().some((c) => c.path.includes('cursor=o2'))).toBe(true);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});
