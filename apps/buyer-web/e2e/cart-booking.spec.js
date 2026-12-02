import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// A booking line in the cart (E05-T03, ADR-017 D5; the built R31 shape on the cart mock, backend E07-T25): the slot and the hold expiry, a
// change the slot refuses, and "Chọn lại giờ". The line is added through the mock's
// route in the page (the picker has its own spec, slot-picker.spec.js). The line needs a signed-in cart (a guest cart cannot hold a slot). Navigation stays inside the
// app after sign-in.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const NBSP = ' ';

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  // A signed-in buyer with no active cart yet gets 404 from `GET /carts/current` (built contract, Cart SAD).
  const noCartYet = (message) => / 404 /.test(message.text()) && /\/api\/carts\/current\?/.test(message.location().url);
  page.on('console', (message) => message.type() === 'error' && !noCartYet(message) && testInfo.consoleErrors.push(message.text()));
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

// The refused increase is a 409 the browser reports as a console error.
// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.consoleErrors.filter((e) => !/status of 409/.test(e))).toEqual([]);
});

/** Holds a slot through the mock's cart route, as the slot picker will (E05-T02): the cart is the signed-in buyer's. */
async function holdSlot(page, testInfo, { quantity, slotId }) {
  const added = testInfo.api.find((c) => /\/api\/carts\/[^/]+\/line-items$/.test(c.path));
  const cartId = /\/carts\/([^/]+)\//.exec(added.path)[1];
  const status = await page.evaluate(async ({ cartId, quantity, slotId }) => {
    const response = await fetch(`/api/carts/${cartId}/line-items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': 'pk_e2e_placeholder', Authorization: 'Bearer e2e' },
      body: JSON.stringify({ variantId: 'var_mock_court_hour', quantity, slotId }),
    });
    return response.status;
  }, { cartId, quantity, slotId });
  expect(status).toBe(200);
}

test('a held slot in the cart: the slot, the hold, a refused change, and "Chọn lại giờ"', async ({ page }, testInfo) => {
  await page.goto('/sign-in?returnTo=%2Fstalls%2Fstl_mock_lunch');
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await page.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }).click();
  await expect(page.getByRole('link', { name: 'Giỏ hàng 1 món' })).toBeVisible();

  // A held slot for 2 places: 150.000 ₫ each, held 15 minutes from the add (12:30 → 12:45).
  await holdSlot(page, testInfo, { quantity: 2, slotId: 'slot_mock_2' });
  await page.getByRole('link', { name: 'Giỏ hàng 1 món' }).click();
  const lines = page.getByRole('list', { name: 'Món trong giỏ' }).getByRole('listitem');
  await expect(lines).toHaveCount(2);
  const court = lines.filter({ hasText: 'Sân cầu lông' });
  await expect(court).toContainText('Giữ chỗ đến 12:45');
  await expect(court).toContainText('15:00–16:00');
  await expect(page.locator('.cart-totals__row--total dd')).toHaveText(`345.000${NBSP}₫`);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('cart-booking.png'), fullPage: true });

  // The slot has two places: a third is refused by its reason, and the line keeps 2.
  await page.getByRole('button', { name: 'Tăng số lượng Sân cầu lông (1 giờ)' }).click();
  await expect(page.getByText('Giờ này đã hết chỗ, vui lòng chọn giờ khác.')).toBeVisible();
  await expect(court.locator('.stepper__value')).toHaveText('2');

  // "Chọn lại giờ" releases the hold and opens the stall page.
  await court.getByRole('button', { name: 'Chọn lại giờ' }).click();
  await expect(page).toHaveURL(/\/stalls\/stl_mock_lunch$/);
  await expect(page.getByRole('link', { name: 'Giỏ hàng 1 món' })).toBeVisible();
});

// E05-T04 (ADR-017 D6): a cart that holds a slot is prepaid only (the built read omits cash, backend ADR-077); VietQR places the order.
test('checkout of a booking cart: no cash, VietQR places the order', async ({ page }, testInfo) => {
  await page.goto('/sign-in?returnTo=%2Fstalls%2Fstl_mock_lunch');
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await page.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }).click();
  await expect(page.getByRole('link', { name: 'Giỏ hàng 1 món' })).toBeVisible();
  await holdSlot(page, testInfo, { quantity: 2, slotId: 'slot_mock_2' });
  await page.getByRole('link', { name: 'Giỏ hàng 1 món' }).click();
  await page.getByRole('link', { name: 'Đặt hàng' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Đặt hàng' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Chuyển khoản VietQR' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' })).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('checkout-booking.png'), fullPage: true });

  await page.getByRole('radio', { name: 'Giao tận nơi' }).check();
  await page.getByRole('textbox', { name: 'Block hoặc toà nhà' }).fill('Block B1');
  await page.getByRole('textbox', { name: 'Số căn hộ' }).fill('12.03');
  await page.getByRole('radio', { name: 'Chuyển khoản VietQR' }).check();
  await page.getByRole('button', { name: 'Đặt hàng' }).click();
  await expect(page).toHaveURL(/\/orders\/order_mock_\d+\/payment$/);
});
