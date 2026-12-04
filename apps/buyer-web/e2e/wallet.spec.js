import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// Wallet credit at checkout (E11-T04, ADR-031) on the production build, 12:30. /api is the mock of the built cart credit routes (backend
// E07-T04: `PUT|DELETE /carts/{id}/wallet-credit`, the 409 reasons, a 200.000 đ balance) and of the built `GET /me/wallet` (backend ADR-089 D2);
// the full-credit placement is `POST /carts/{id}/checkout/complete-with-credit` (backend ADR-089 D3). Sign-in and /me/customer are stubbed as in checkout.spec.js.
// Every intentional 4xx is a refusal of this feature: 403 (the guest's first checkout, `signInRequired`) and 409 (a credit above the total).
// There is no expected 404 here, so no console location URL rule is needed.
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
  expect(testInfo.consoleErrors.filter((e) => !/status of (403|409)/.test(e))).toEqual([]);
});

const wallet = (page) => page.getByRole('group', { name: 'Số dư ví' });
const amount = (page) => wallet(page).getByRole('textbox');

/** Cart → checkout as a guest (no wallet control), then sign in and come back to the filled form. */
async function reachCheckoutSignedIn(page) {
  await page.goto('/stalls/stl_mock_lunch');
  await page.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }).click();
  await page.getByRole('link', { name: 'Xem giỏ hàng' }).click();
  await page.getByRole('link', { name: 'Đặt hàng' }).click();
  await expect(wallet(page)).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Block hoặc toà nhà' }).fill('Block B1');
  await page.getByRole('textbox', { name: 'Số căn hộ' }).fill('12.03');
  await page.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }).check();
  await page.getByRole('button', { name: 'Đặt hàng' }).click();
  await expect(page.getByText('Đăng nhập để đặt món. Giỏ hàng và thông tin nhận món của bạn được giữ lại.')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/checkout\?payment=cod$/);
  await expect(page.getByRole('textbox', { name: 'Block hoặc toà nhà' })).toHaveValue('Block B1');
}

test('checkout: a guest has no wallet control; signed in, the buyer sees the balance, applies, is refused above the total, and removes credit', async ({ page }, testInfo) => {
  await reachCheckoutSignedIn(page);
  await expect(wallet(page)).toBeVisible();
  await expect(page.getByTestId('wallet-balance')).toContainText('200.000');
  await expect(amount(page)).toHaveValue('45000'); // ASSUMPTION (ADR-031 D4): the largest amount allowed
  await amount(page).fill('20000');
  await wallet(page).getByRole('button', { name: 'Áp dụng' }).click();
  await expect(page.getByText(/Số dư ví -20\.000/)).toBeVisible();
  await expect(page.getByText(/Cần thanh toán/)).toContainText('25.000');
  await expect(page.getByTestId('wallet-balance')).toContainText('180.000');
  expect(testInfo.api.filter((c) => c.method === 'PUT' && c.path.endsWith('/wallet-credit')).length).toBe(1);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('wallet-applied.png'), fullPage: true });

  // Above the payable total: refused in Vietnamese; nothing changes.
  await amount(page).fill('99999');
  await wallet(page).getByRole('button', { name: 'Áp dụng' }).click();
  await expect(wallet(page).getByRole('alert')).toHaveText('Số tiền vượt quá số cần thanh toán. Hãy nhập số nhỏ hơn.');
  await expect(page.getByText(/Số dư ví -20\.000/)).toBeVisible();

  await wallet(page).getByRole('button', { name: 'Bỏ số dư' }).click();
  await expect(page.getByText(/Số dư ví -/)).toHaveCount(0);
  await expect(page.getByText(/Tổng cộng/)).toContainText('45.000');
  expect(testInfo.api.some((c) => c.method === 'DELETE' && c.path.endsWith('/wallet-credit'))).toBe(true);
  // The balance and the amount are not kept on the device.
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/availableAmount|wallet-credit/);
});

test('checkout: credit that covers the whole total hides the payment step and places the order with one complete-with-credit call', async ({ page }, testInfo) => {
  await reachCheckoutSignedIn(page);
  await wallet(page).getByRole('button', { name: 'Áp dụng' }).click(); // the suggestion: 45.000 covers the dish
  await expect(page.getByTestId('full-credit')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Thanh toán' })).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('wallet-full-credit.png'), fullPage: true });
  // The guest's refused attempt in reachCheckoutSignedIn also posted /checkout; only the placement is counted here.
  testInfo.api.length = 0;
  await page.getByRole('button', { name: 'Đặt hàng bằng số dư ví' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeVisible();
  await expect(page.getByText('Đã thanh toán bằng số dư ví')).toBeVisible();
  const checkout = testInfo.api.filter((c) => c.method === 'POST' && /\/checkout(\/|$)/.test(c.path));
  expect(checkout.map((c) => c.path.split('/').slice(-1)[0])).toEqual(['complete-with-credit']);
});

// E13-T04 (ADR-035 D4; store R44): the read-only history on the wallet screen; the mock holds 24 movements, the list pages at 20.
test('wallet screen: the history lists signed movements with an order link and pages with "Xem thêm"', async ({ page }) => {
  await page.goto('/account/wallet');
  await page.getByRole('region', { name: 'Ví của tôi' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/account\/wallet$/);
  const history = page.getByRole('region', { name: 'Lịch sử ví' });
  await expect(history.getByRole('listitem')).toHaveCount(20);
  await expect(history.getByRole('link', { name: /^Đơn hàng #\d+$/ }).first()).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await history.getByRole('button', { name: 'Xem thêm' }).click();
  await expect(history.getByRole('listitem')).toHaveCount(24);
  await expect(history.getByRole('button', { name: 'Xem thêm' })).toHaveCount(0);
});
