import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// Checkout (E02-T06, ADR-006) on the production build: a guest at 12:30 fills the form, is asked to sign in
// (403 signInRequired), signs in through the real oidc-client-ts and the stand-in issuer, comes back to the
// filled form, and places the order. /api is the mock (built checkout and completion; provisional R12 and
// E07-T19), except /auth/login and /me/customer, answered here as the built backend does.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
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
  testInfo.storageWrites = [];
  await page.exposeFunction('__recordStorageWrite', (key, value) => testInfo.storageWrites.push({ key, value }));
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function recordSetItem(key, value) {
      window.__recordStorageWrite(String(key), String(value));
      return setItem.call(this, key, value);
    };
  });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.consoleErrors.filter((e) => !/status of 403/.test(e))).toEqual([]);
});

test('guest → sign-in on 403 → back on the filled form → one order', async ({ page }, testInfo) => {
  await page.goto('/stalls/stl_mock_lunch');
  await page.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }).click();
  await page.getByRole('link', { name: 'Xem giỏ hàng' }).click();
  await page.getByRole('link', { name: 'Đặt hàng' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Đặt hàng' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Block hoặc toà nhà' }).fill('Block B1');
  await page.getByRole('textbox', { name: 'Số căn hộ' }).fill('12.03');
  await page.getByRole('textbox', { name: 'Ghi chú cho gian hàng (không bắt buộc)' }).fill('Gọi trước khi giao');
  await page.getByRole('radio', { name: 'Chuyển khoản VietQR' }).check();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('checkout.png'), fullPage: true });
  await page.getByRole('button', { name: 'Đặt hàng' }).click();

  await expect(page.getByText('Đăng nhập để đặt món. Giỏ hàng và thông tin nhận món của bạn được giữ lại.')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();

  // Back from the provider: the claimed cart, the saved details, the payment choice; nothing submitted yet.
  await expect(page).toHaveURL(/\/checkout\?payment=vietqr_direct$/);
  await expect(page.getByRole('textbox', { name: 'Block hoặc toà nhà' })).toHaveValue('Block B1');
  await expect(page.getByRole('textbox', { name: 'Số căn hộ' })).toHaveValue('12.03');
  await expect(page.getByRole('radio', { name: 'Chuyển khoản VietQR' })).toBeChecked();
  expect(testInfo.api.filter((c) => c.path.endsWith('/checkout/complete'))).toEqual([]);
  await page.getByRole('button', { name: 'Đặt hàng' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Đặt hàng thành công' })).toBeVisible();
  await expect(page).toHaveURL(/\/orders\/order_mock_1\/payment$/);
  expect(testInfo.api.filter((c) => c.path.endsWith('/checkout/complete'))).toHaveLength(1);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('order-placed.png'), fullPage: true });

  // The address and note went to the backend only: never written to browser storage.
  const written = JSON.stringify(testInfo.storageWrites);
  for (const value of ['Block B1', '12.03', 'Gọi trước khi giao']) expect(written).not.toContain(value);
});
