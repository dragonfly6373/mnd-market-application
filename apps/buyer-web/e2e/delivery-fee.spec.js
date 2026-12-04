import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// A stall's self-delivery fee (E02-T40, ADR-032, backend ADR-093) on the production build, 16:00 (the dessert stall is open and charges 10.000 đ for
// delivery in the mock). /api is the cart mock. The first placement stops on the fee the buyer has not seen; the second places the order, and the order detail shows the fee.
// Every intentional 4xx is a refusal of this feature: the guest's 403 (`signInRequired`).
const LUNCH = new Date('2026-11-23T16:00:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await page.addInitScript((cluster) => {
    if (!localStorage.getItem('mnd-market.cluster')) localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 }));
  }, EHOME3);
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
  expect(testInfo.consoleErrors.filter((e) => !/status of 403/.test(e))).toEqual([]);
});


test('checkout: delivery shows the fee after the choice, the first placement asks to confirm it, the second places the order and the order shows it', async ({ page }, testInfo) => {
  await page.goto(`/stalls/stl_mock_dessert`);
  await page.getByRole('button', { name: 'Thêm Chè thái vào giỏ' }).click();
  await page.getByRole('link', { name: 'Xem giỏ hàng' }).click();
  await page.getByRole('link', { name: 'Đặt hàng' }).click();
  const delivery = page.getByRole('radio', { name: 'Giao tận nơi' });
  // No fee before the buyer picks delivery, and none for pickup.
  await expect(page.getByText(/Phí giao hàng/)).toHaveCount(0);
  await delivery.check();
  await page.getByRole('textbox', { name: 'Block hoặc toà nhà' }).fill('Block C1');
  await page.getByRole('textbox', { name: 'Số căn hộ' }).fill('12.03');
  await page.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }).check();
  await page.getByRole('button', { name: 'Đặt hàng' }).click();
  // The fee is only known once the mode is saved: nothing is completed, the buyer sees the new total.
  await expect(page.getByText('Giỏ hàng cần cập nhật trước khi đặt hàng.')).toBeVisible();
  await expect(page.getByText(/Phí giao hàng 10\.000/)).toBeVisible();
  await expect(page.locator('.choice', { has: delivery })).toContainText('Phí giao hàng: 10.000');
  await expect(page.getByText(/Tổng cộng/)).toContainText('35.000');
  expect(testInfo.api.some((c) => c.path.endsWith('/checkout/complete'))).toBe(false);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);

  // The cart totals show the fee as its own row.
  await page.getByRole('link', { name: 'Xem lại giỏ hàng' }).click();
  // Scope to the cart page: while the route switches, the checkout's summary line and delivery hint also contain the words.
  const cartPage = page.getByRole('region', { name: 'Giỏ hàng', exact: true });
  await expect(cartPage.getByText('Phí giao hàng', { exact: true })).toBeVisible();
  await expect(cartPage.getByText('Tổng cộng', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Đặt hàng' }).click();

  // The guest signs in on the second placement, then places it.
  await page.getByRole('button', { name: 'Đặt hàng' }).click();
  await expect(page.getByText('Đăng nhập để đặt món. Giỏ hàng và thông tin nhận món của bạn được giữ lại.')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/checkout\?payment=cod$/);
  await page.getByRole('button', { name: 'Đặt hàng' }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+\/payment$/);
  expect(testInfo.api.filter((c) => c.path.endsWith('/checkout/complete'))).toHaveLength(1);

  // A full page load drops the in-memory session (no reload after sign-in), so sign in again on the order page, the way
  // orders.spec.js does, before reading the order's totals.
  await page.goto(page.url().replace(/\/payment$/, ''));
  await page.getByRole('region', { name: 'Chi tiết đơn hàng' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page.getByText('Phí giao hàng', { exact: true }).locator('xpath=following-sibling::dd')).toContainText('10.000');
  await expect(page.getByText('Tổng cộng', { exact: true }).locator('xpath=following-sibling::dd')).toContainText('35.000');
});
