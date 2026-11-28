import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// My orders (E02-T10, Storefront SAD §4 J7): signed out on the list → sign in through the real oidc-client-ts
// and the stand-in issuer → the list, the next page, and one order's detail. The mock serves 24 orders.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
// The mock's `st_mock_closed` is not a stall: its lookup is an expected 404, which the browser reports.
const EXPECTED_404 = /^Failed to load resource: .* 404 .*\/api\/local-market\/stalls\?storeId=st_mock_closed$/;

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

test('signed out on my orders → sign in → list, next page, and an order', async ({ page }, testInfo) => {
  await page.goto('/orders');
  const main = page.getByRole('region', { name: 'Đơn hàng của tôi' });
  await expect(main.getByText('Đăng nhập để xem đơn hàng')).toBeVisible();
  expect(testInfo.api.some((c) => c.path.includes('/me/orders'))).toBe(false);

  await main.getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/orders$/);
  const rows = page.getByRole('list', { name: 'Đơn hàng' }).getByRole('link');
  await expect(rows).toHaveCount(20);
  await expect(rows.first()).toContainText('Đơn hàng #1002');
  await expect(rows.first()).toContainText('Cơm Nhà Lan');
  await expect(rows.first()).toContainText('Đã huỷ');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('orders-list.png'), fullPage: true });

  await page.getByRole('button', { name: 'Xem thêm' }).click();
  await expect(rows).toHaveCount(24);
  await expect(page.getByRole('button', { name: 'Xem thêm' })).toHaveCount(0);

  await rows.nth(1).click();
  await expect(page).toHaveURL(/\/orders\/order_mock_paid$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Đơn hàng #1001' })).toBeVisible();
  await expect(page.getByText('Đang chuẩn bị')).toBeVisible();
  await expect(page.getByText('Block B, Kiot 03')).toBeVisible();
  await expect(page.getByText('Giao tận nơi: Block A2, 04.12')).toBeVisible();
  // The dish name is the line's productTitle, not the variant title the backend sends as `title` (backend ADR-066 D4).
  await expect(page.getByRole('region', { name: 'Món đã đặt' }).getByRole('listitem')).toHaveText([/^Cơm gà xối mỡ2 × /]);
  await expect(page.getByText('Cần huỷ hoặc thay đổi đơn hàng? Vui lòng liên hệ trực tiếp gian hàng.')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('order-detail.png'), fullPage: true });

  // The address stays in memory: nothing about the order reaches storage.
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toMatch(/Block A2|04\.12|order_mock/);
});

test('the account menu opens my orders, and closes after the choice', async ({ page }) => {
  await page.goto('/orders');
  await page.getByRole('region', { name: 'Đơn hàng của tôi' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/orders$/);
  await page.getByRole('link', { name: 'Trang chủ' }).click();
  // Below the mobile breakpoint the toggle shows only its icon; "Tài khoản" stays as its accessible name.
  await page.getByRole('banner').locator('summary').click();
  const entry = page.getByRole('banner').getByRole('link', { name: 'Đơn hàng của tôi' });
  await expect(entry).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await entry.click();
  await expect(page).toHaveURL(/\/orders$/);
  await expect(page.getByRole('list', { name: 'Đơn hàng' }).getByRole('link')).toHaveCount(20);
  await expect(entry).toBeHidden();
});
