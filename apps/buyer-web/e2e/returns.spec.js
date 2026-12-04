import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// Order returns (E09-T04; ADR-029) against the return mock that follows the built store routes (store run 33): sign in → a completed
// order → request a return → see it listed → cancel it; a closed window is explained; an inspected return shows its refund.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
// The mock's `st_mock_closed` is not a stall, and an order with no seller rating answers 404 (E03-T03): both are expected on the order pages.
// A refused request (the closed window, `409`) is logged by the browser too.
const EXPECTED_404 = /^Failed to load resource: .* (404 .*\/api\/(local-market\/stalls\?storeId=st_mock_closed|orders\/[^/]+\/seller-rating)|409 .*\/api\/me\/orders\/order_mock_past_9\/returns)$/;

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

async function openOrder(page, orderId) {
  await page.locator(`a[href$="/orders/${orderId}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${orderId}$`));
}

test('order returns: request, see the list, cancel while nothing was inspected', async ({ page }, testInfo) => {
  await page.goto('/orders');
  await page.getByRole('region', { name: 'Đơn hàng của tôi' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/orders$/);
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
  await page.goto('/orders');
  await page.getByRole('region', { name: 'Đơn hàng của tôi' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/orders$/);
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
  await page.goto('/orders');
  await page.getByRole('region', { name: 'Đơn hàng của tôi' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/orders$/);
  const row = page.locator('a[href$="/orders/order_mock_past_8"]');
  await expect(row.getByText('Đã nhận hàng trả', { exact: true })).toBeVisible();
  await expect(row.getByText(/^Yêu cầu trả hàng #/)).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});
