import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// Promotion code on the cart and checkout (E04-T07, ADR-021) on the production build, 12:30. /api is the mock of backend
// ADR-081 (`PUT|DELETE /carts/{id}/promotion-code`, refusal reasons, a code kept with its reason when it stops applying) and ADR-079 (a code taken
// first refuses completion with 409 `promotionUsageLimitReached`), except /auth/login and /me/customer, as in checkout.spec.js.
// Every intentional 4xx is a refusal of this feature: 400 (unknown code), 409 (refused codes, a spent code) and 403 (the
// guest's first checkout, `signInRequired`).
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
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.consoleErrors.filter((e) => !/status of (400|403|409)/.test(e))).toEqual([]);
});

const applyCode = async (page, code) => {
  await page.getByRole('textbox', { name: /Mã giảm giá|Dùng mã khác/ }).fill(code);
  await page.getByRole('group', { name: 'Mã giảm giá' }).getByRole('button', { name: 'Áp dụng' }).click();
};
const totalRow = (page, label) => page.getByText(label, { exact: true }).locator('xpath=following-sibling::dd');

test('cart: apply, refusals in Vietnamese, a code that stops applying, check again, replace and remove', async ({ page }, testInfo) => {
  await page.goto('/stalls/stl_mock_lunch');
  await page.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }).click();
  await expect(page.getByRole('link', { name: 'Giỏ hàng 1 món' })).toBeVisible();
  await page.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }).click();
  await expect(page.getByRole('link', { name: 'Giỏ hàng 2 món' })).toBeVisible();
  await page.goto('/cart');
  await expect(page.getByText('Tổng cộng', { exact: true })).toBeVisible();

  await applyCode(page, 'GIAM10');
  await expect(page.getByText(/Đã áp dụng mã/)).toBeVisible();
  await expect(totalRow(page, 'Giảm giá')).toContainText('9.000');
  await expect(totalRow(page, 'Tổng cộng')).toContainText('81.000');
  expect(testInfo.api.filter((c) => c.method === 'PUT' && c.path.endsWith('/promotion-code')).length).toBe(1);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('promotion-applied.png'), fullPage: true });

  // A refused code leaves the earlier one in place and says why.
  await applyCode(page, 'HETLUOT');
  await expect(page.getByRole('alert')).toHaveText('Mã này đã được dùng hết lượt.');
  await applyCode(page, 'KHONGCO');
  await expect(page.getByRole('alert')).toHaveText('Mã giảm giá không đúng. Kiểm tra lại cách viết rồi thử lại.');
  await expect(totalRow(page, 'Giảm giá')).toContainText('9.000');
  expect(await axeViolations(page)).toEqual([]);

  // One portion fewer: the subtotal is below the code's minimum, so the discount disappears at the recalculation.
  await page.getByRole('button', { name: 'Giảm số lượng Cơm gà xối mỡ' }).click();
  await expect(page.getByText(/Mã giảm giá không còn áp dụng cho giỏ hàng này/)).toBeVisible();
  await expect(page.getByText('Giảm giá', { exact: true })).toHaveCount(0);
  await expect(totalRow(page, 'Tổng cộng')).toContainText('45.000');
  // The cart read carries the stored code and why it does not apply (backend ADR-081 D6): no "Kiểm tra lại", and a reload keeps it.
  await expect(page.getByText('Mã này không áp dụng cho giỏ hàng hiện tại.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kiểm tra lại' })).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.reload();
  await expect(page.getByText(/Mã giảm giá không còn áp dụng cho giỏ hàng này/)).toBeVisible();
  await expect(page.getByText('Mã này không áp dụng cho giỏ hàng hiện tại.')).toBeVisible();
  await expect(page.locator('.promotion-code__status code')).toHaveText('GIAM10');

  // Back to two portions: the backend checks the code again and it applies; a reload keeps it; another code replaces it; then it is removed.
  await page.getByRole('button', { name: 'Tăng số lượng Cơm gà xối mỡ' }).click();
  await expect(totalRow(page, 'Tổng cộng')).toContainText('81.000');
  await expect(totalRow(page, 'Giảm giá')).toContainText('9.000');
  await page.reload();
  await expect(page.getByText(/Đã áp dụng mã/)).toBeVisible();
  await expect(page.locator('.promotion-code__status code')).toHaveText('GIAM10');
  await expect(totalRow(page, 'Giảm giá')).toContainText('9.000');
  await applyCode(page, 'THUONG-MOCK-0001');
  await expect(page.locator('.promotion-code__status code')).toHaveText('THUONG-MOCK-0001');
  await page.getByRole('button', { name: 'Bỏ mã' }).click();
  await expect(page.getByText('Giảm giá', { exact: true })).toHaveCount(0);
  await expect(totalRow(page, 'Tổng cộng')).toContainText('90.000');
  expect(testInfo.api.some((c) => c.method === 'DELETE' && c.path.endsWith('/promotion-code'))).toBe(true);
  // The codes are not kept on the device.
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/GIAM10|THUONG-MOCK/);
});

test('checkout: a code taken first refuses completion, the cart stays open without the discount, and the next order is placed', async ({ page }, testInfo) => {
  await page.goto('/stalls/stl_mock_lunch');
  await page.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }).click();
  await page.getByRole('link', { name: 'Xem giỏ hàng' }).click();
  await page.getByRole('link', { name: 'Đặt hàng' }).click();
  await page.getByRole('textbox', { name: 'Block hoặc toà nhà' }).fill('Block B1');
  await page.getByRole('textbox', { name: 'Số căn hộ' }).fill('12.03');
  await page.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }).check();
  await page.getByRole('button', { name: 'Đặt hàng' }).click();
  await expect(page.getByText('Đăng nhập để đặt món. Giỏ hàng và thông tin nhận món của bạn được giữ lại.')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/checkout\?payment=cod$/);
  await expect(page.getByRole('textbox', { name: 'Block hoặc toà nhà' })).toHaveValue('Block B1');

  await applyCode(page, 'DUALUOT');
  await expect(page.getByText(/Đã áp dụng mã/)).toBeVisible();
  await expect(page.getByText(/Giảm giá -4\.500/)).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Đặt hàng' }).click();

  const notice = page.getByRole('alert').filter({ hasText: 'Mã giảm giá vừa được dùng hết lượt' });
  await expect(notice).toBeVisible();
  await expect(page).toHaveURL(/\/checkout\?payment=cod$/);
  await expect(page.getByText(/Giảm giá -/)).toHaveCount(0);
  await expect(page.getByText(/Đã áp dụng mã/)).toHaveCount(0);
  await expect(page.getByText('Mã này đã được dùng hết lượt.')).toBeVisible();
  await expect(page.getByText(/Tổng cộng/)).toContainText('45.000');
  expect(testInfo.api.some((c) => c.method === 'POST' && c.path.endsWith('/recalculate'))).toBe(true);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('promotion-spent.png'), fullPage: true });

  await page.getByRole('button', { name: 'Đặt hàng' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeVisible();
});
