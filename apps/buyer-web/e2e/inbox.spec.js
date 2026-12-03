import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// The inbox (E08-T05; ADR-025 D7; backend ADR-085) against the mock of the built routes: signed out → sign in → 20 of 25
// messages (17 unread), the next page, mark one and all read, follow a message, and the promotions opt-in (off by default).
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
// The mock's `st_mock_closed` is not a stall; an order with no seller rating answers 404 (E03-T03): the order list page is not opened here.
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

test('signed out → sign in → inbox: next page, read marks, the account count, and the promotions opt-in', async ({ page }, testInfo) => {
  await page.goto('/inbox');
  const main = page.getByRole('region', { name: 'Hộp thư' });
  expect(testInfo.api.some((c) => c.path.includes('/me/notifications'))).toBe(false);
  await main.getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/inbox$/);

  const rows = page.getByRole('list', { name: 'Thông báo' }).getByRole('listitem');
  await expect(rows).toHaveCount(20);
  await expect(page.getByText('Bạn có 17 thông báo chưa đọc')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('inbox.png'), fullPage: true });

  await page.getByRole('button', { name: 'Xem thêm' }).click();
  await expect(rows).toHaveCount(25);
  await page.getByRole('button', { name: /^Đánh dấu đã đọc:/ }).first().click();
  await expect(page.getByText('Bạn có 16 thông báo chưa đọc')).toBeVisible();
  // Below the mobile breakpoint the toggle shows only its icon; open and close the menu through its summary.
  const accountToggle = page.getByRole('banner').locator('summary');
  await accountToggle.click();
  await expect(page.getByRole('link', { name: /^Hộp thư 16 chưa đọc$/ })).toBeVisible();
  // The open menu covers the page content: close it before acting on the inbox.
  await accountToggle.click();
  await page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }).click();
  await expect(page.getByText('Bạn đã đọc hết thông báo')).toBeVisible();
  await accountToggle.click();
  await expect(page.getByRole('link', { name: 'Hộp thư', exact: true })).toBeVisible();
  await accountToggle.click();

  const promotions = page.getByRole('checkbox', { name: 'Nhận thông báo khuyến mãi' });
  await expect(promotions).not.toBeChecked();
  // Server-confirmed control: the box changes only when the PUT answers, so click and await the state (never check()).
  await promotions.click();
  await expect(promotions).toBeChecked();
  await expect.poll(() => testInfo.api.some((c) => c.method === 'PUT' && c.path.endsWith('/me/notification-preferences'))).toBe(true);
  expect(await axeViolations(page)).toEqual([]);
});
