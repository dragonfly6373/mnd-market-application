import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// Order chat (E08-T04; ADR-025 D6) against the PROVISIONAL chat mock (R39; backend ADR-084 buyer routes not committed yet): sign in →
// an order → start the conversation → send → the stall's reply → report it.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
// The mock's `st_mock_closed` is not a stall, and an order with no seller rating answers 404 (E03-T03): both are expected on the order pages.
const EXPECTED_404 = /^Failed to load resource: .* 404 .*\/api\/(local-market\/stalls\?storeId=st_mock_closed|orders\/[^/]+\/seller-rating)$/;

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

test('order chat: the notice, start, send, the stall reply, and a report', async ({ page }, testInfo) => {
  await page.goto('/orders');
  await page.getByRole('region', { name: 'Đơn hàng của tôi' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/orders$/);
  await page.getByRole('list', { name: 'Đơn hàng' }).getByRole('link').nth(1).click();
  await expect(page).toHaveURL(/\/orders\/order_mock_paid$/);

  const chat = page.getByRole('region', { name: 'Trò chuyện với gian hàng' });
  await expect(chat.getByText(/được lưu 90 ngày sau khi đơn hàng đóng/)).toBeVisible();
  await expect(chat.getByRole('textbox')).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await chat.getByRole('button', { name: 'Bắt đầu trò chuyện' }).click();
  await expect.poll(() => testInfo.api.some((c) => c.method === 'POST' && c.path.endsWith('/conversation'))).toBe(true);
  await chat.getByRole('textbox', { name: 'Tin nhắn' }).fill('Cho mình hỏi giờ giao');
  await chat.getByRole('button', { name: 'Gửi' }).click();
  const messages = chat.getByRole('list', { name: 'Tin nhắn' }).getByRole('listitem');
  await expect(messages).toHaveCount(2);
  await expect(chat.getByRole('textbox', { name: 'Tin nhắn' })).toHaveValue('');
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
