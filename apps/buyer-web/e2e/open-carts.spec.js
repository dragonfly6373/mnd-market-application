import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// Open carts restored on a fresh browser (E08-T07; ADR-027) on the production build. /api is the mock: the built cart routes and
// `GET /me/carts` (R41), with `/auth/login` and `/me/customer` answered as the built backend does. A guest holds a cart at two stalls,
// signs in at checkout of one and orders it, then the browser forgets its local cart pointers (a new device or a storage reset).
// Signing in again lists only the cart that is still open: the finished one is not revived.
const MORNING = new Date('2026-11-23T10:15:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(MORNING);
  await page.addInitScript((cluster) => {
    if (!localStorage.getItem('mnd-market.cluster')) localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 }));
  }, EHOME3);
  await serveMockApi(page, testInfo.api, { now: () => MORNING });
  await serveOidcIssuer(page);
  await page.route(/\/api\/(auth\/login|me\/customer)$/, (route) => {
    const login = route.request().url().endsWith('/auth/login');
    const data = login ? { state: 'AUTHENTICATED', authIdentityId: 'aid_e2e', provider: 'oidc', sessionToken: null, deviceToken: null, phoneVerificationRequired: true } : { id: 'cus_e2e' };
    return route.fulfill({ status: login ? 200 : 201, json: { data, meta: null, errors: [] } });
  });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  // The guest's first checkout is refused with 403 signInRequired, as designed.
  expect(testInfo.consoleErrors.filter((e) => !/status of 403/.test(e))).toEqual([]);
});

test('a signed-in buyer on a fresh browser gets the open carts back, and a cart finished at checkout is not revived', async ({ page }, testInfo) => {
  await page.goto('/stalls/stl_mock_morning');
  await page.getByRole('button', { name: 'Thêm Xôi gà xé vào giỏ' }).click();
  await expect(page.getByRole('link', { name: 'Giỏ hàng 1 món' })).toBeVisible();
  await page.goto('/stalls/stl_mock_lunch');
  await page.getByRole('button', { name: 'Thêm Phở bò tái vào giỏ' }).click();
  await expect(page.getByRole('link', { name: 'Giỏ hàng 2 món' })).toBeVisible();

  // Order the lunch cart (the guest signs in on the 403, which also claims the morning cart); the morning cart stays open.
  await page.getByRole('link', { name: 'Xem giỏ hàng' }).click();
  await page.getByRole('region', { name: 'Cơm Nhà Lan' }).getByRole('link', { name: 'Đặt hàng' }).click();
  await page.getByRole('textbox', { name: 'Block hoặc toà nhà' }).fill('Block B1');
  await page.getByRole('textbox', { name: 'Số căn hộ' }).fill('12.03');
  await page.getByRole('radio', { name: 'Chuyển khoản VietQR' }).check();
  await page.getByRole('button', { name: 'Đặt hàng' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/checkout\?payment=vietqr_direct$/);
  await page.getByRole('button', { name: 'Đặt hàng' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeVisible();
  expect(testInfo.api.filter((c) => c.path.endsWith('/checkout/complete'))).toHaveLength(1);

  // A fresh browser: no local cart pointer, no session. Sign in again, then use the app's own links.
  await page.evaluate(() => localStorage.removeItem('mnd-market.cart'));
  await page.goto('/sign-in?returnTo=%2F');
  expect(await page.evaluate(() => localStorage.getItem('mnd-market.cart'))).toBeNull();
  const before = testInfo.api.length;
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/$/);

  // The header count is the open cart's quantity; the cart page lists it as one stall card, with its lines read from the backend.
  await expect(page.getByRole('link', { name: 'Giỏ hàng 1 món' })).toBeVisible();
  await page.getByRole('link', { name: 'Giỏ hàng 1 món' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  const morningCard = page.getByRole('region', { name: 'Bếp Cô Ba' });
  await expect(morningCard.getByRole('list', { name: 'Món trong giỏ' }).getByRole('listitem')).toHaveCount(1);
  await expect(morningCard.getByText('Xôi gà xé')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Cơm Nhà Lan' })).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);

  const after = () => testInfo.api.slice(before).filter((c) => c.method === 'GET').map((c) => c.path);
  await expect.poll(() => after().some((p) => p.endsWith('/me/carts'))).toBe(true);
  expect(after().some((p) => p.includes('storeId=st_mock_morning'))).toBe(true);
  // The finished cart was never listed, so its stall was never looked up.
  expect(after().some((p) => p.includes('storeId=st_mock_lunch'))).toBe(false);
});
