import { expect, test } from '@playwright/test';
import { vietQrPayload } from '@mnd-market/shared-logic/mocks';
import { axeViolations, decodeQrPng, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// Checkout (E02-T06, ADR-006) on the production build: a guest at 12:30 fills the form, is asked to sign in
// (403 signInRequired), signs in through the real oidc-client-ts and the stand-in issuer, comes back to the
// filled form, and places the order, then pays by VietQR (E02-T07, ADR-007). /api is the mock (built
// checkout, completion and order read; provisional backend ADR-058, E07-T19 and R13), except /auth/login and
// /me/customer, answered here as the built backend does.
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

test('guest → sign-in on 403 → back on the filled form → one order → VietQR instructions', async ({ page, context }, testInfo) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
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

  await expect(page.getByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeVisible();
  await expect(page).toHaveURL(/\/orders\/order_mock_1\/payment$/);
  expect(testInfo.api.filter((c) => c.path.endsWith('/checkout/complete'))).toHaveLength(1);

  // J6: the order read, then the instructions; the drawn code scans as the backend's payload, unchanged.
  const code = page.getByRole('img', { name: /^Mã VietQR chuyển khoản 45\.000/ });
  await expect(code).toBeVisible();
  await expect(page.getByText('Đơn hàng #1043')).toBeVisible();
  expect(testInfo.api.filter((c) => c.method === 'GET' && /\/(me\/orders|orders\/[^/]+\/payment-instructions)/.test(c.path)).map((c) => c.path)).toEqual(['/api/me/orders/order_mock_1', '/api/orders/order_mock_1/payment-instructions']);
  const payload = vietQrPayload({ bankBin: '970000', accountNumber: '000123456789', amount: 45000, reference: '1043' });
  expect(await decodeQrPng(page, await code.screenshot())).toBe(payload);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('payment-vietqr.png'), fullPage: true });

  // Copy puts the exact reference on the clipboard and says so; save gives a PNG that scans the same.
  await page.getByRole('button', { name: 'Sao chép nội dung chuyển khoản' }).click();
  await expect(page.getByText('Đã sao chép')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('1043');
  await page.getByRole('button', { name: 'Sao chép số tiền' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('45000');
  // ADR-009 D2: 300 px wide, or the whole column on a narrower screen.
  const sizes = await code.evaluate((svg) => ({ width: svg.getBoundingClientRect().width, column: svg.parentElement.clientWidth }));
  expect(Math.round(sizes.width)).toBe(Math.min(300, sizes.column));
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Lưu ảnh mã QR' }).click()]);
  expect(download.suggestedFilename()).toBe('vietqr-1043.png');
  const { readFile } = await import('node:fs/promises');
  expect(await decodeQrPng(page, await readFile(await download.path()))).toBe(payload);
  await expect(page.getByRole('button', { name: /đã thanh toán|đã chuyển/i })).toHaveCount(0);

  // The address, the note, and the payee went to and came from the backend only: never written to storage.
  const written = JSON.stringify(testInfo.storageWrites);
  for (const value of ['Block B1', '12.03', 'Gọi trước khi giao', '000123456789', 'NGUYEN VAN MAU', '000201']) expect(written).not.toContain(value);
});

test('a cart that offers no payment method says so, and cannot be submitted (ADR-011 D1)', async ({ page }, testInfo) => {
  // Registered after beforeEach's, so this mock answers: its carts list no payment method.
  await serveMockApi(page, testInfo.api, { now: () => LUNCH, paymentMethods: [] });
  await page.goto('/stalls/stl_mock_lunch');
  await page.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }).click();
  await page.getByRole('link', { name: 'Xem giỏ hàng' }).click();
  await page.getByRole('link', { name: 'Đặt hàng' }).click();
  const payment = page.getByRole('group', { name: 'Thanh toán' });
  await expect(payment).toContainText('Gian hàng chưa nhận thanh toán lúc này. Vui lòng quay lại sau.');
  await expect(payment.getByRole('radio')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Đặt hàng' })).toBeDisabled();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('checkout-no-payment.png'), fullPage: true });
  expect(testInfo.api.some((c) => c.path.endsWith('/checkout'))).toBe(false);
});
