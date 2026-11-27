import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Checkout and payment in the Mini App (E02-T09; ADR-006, ADR-007 D4, D8, ADR-011, ADR-012) on the build with
// the zmp-sdk stand-in, at 360 px, 12:30: a guest orders, signs in with Zalo on 403 without leaving the app,
// comes back to the filled form, places one order, and saves the VietQR code to the gallery through ZMP.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await page.addInitScript((cluster) => {
    if (!localStorage.getItem('mnd-market.cluster')) localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 }));
    window.__zaloStandIn = { accessToken: 'zat_lan', phoneToken: 'pht_900000123' };
  }, EHOME3);
  await serveMiniApp(page, testInfo.offOrigin, BUILDS.zaloStandIn.www);
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  // The guest's first checkout is refused with 403 signInRequired, as designed.
  expect(testInfo.consoleErrors.filter((e) => !/status of 403/.test(e))).toEqual([]);
});

test('guest → sign in with Zalo on 403 → back on the filled form → one order → VietQR saved to the gallery', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/stalls/stl_mock_lunch`);
  await page.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }).click();
  await page.getByRole('link', { name: /^Giỏ hàng/ }).click();
  await page.getByRole('link', { name: 'Đặt hàng' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Đặt hàng' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Block hoặc toà nhà' }).fill('Block B1');
  await page.getByRole('textbox', { name: 'Số căn hộ' }).fill('12.03');
  await page.getByRole('radio', { name: 'Chuyển khoản VietQR' }).check();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('checkout.png'), fullPage: true });
  await page.getByRole('button', { name: 'Đặt hàng' }).click();

  await expect(page).toHaveURL(`${BASE}/sign-in?returnTo=%2Fcheckout%3Fpayment%3Dvietqr_direct`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await expect(page.getByRole('textbox', { name: 'Block hoặc toà nhà' })).toHaveValue('Block B1');
  await expect(page.getByRole('radio', { name: 'Chuyển khoản VietQR' })).toBeChecked();
  await page.getByRole('button', { name: 'Đặt hàng' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Mã VietQR chuyển khoản/ })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('payment.png'), fullPage: true });
  await page.getByRole('button', { name: 'Lưu ảnh mã QR' }).click();
  await expect.poll(() => page.evaluate(() => window.__zaloStandIn.savedImages ?? [])).toEqual(['data:image/png;base64,']);
  await expect(page.getByText('Không lưu được ảnh.')).toHaveCount(0);

  expect(testInfo.api.filter((c) => c.method === 'POST' && c.path.endsWith('/checkout/complete'))).toHaveLength(1);
  const stored = await page.evaluate(() => Object.values(localStorage).join('\n'));
  expect(stored).not.toMatch(/Block B1|12\.03|zat_|pht_|ses_mock/);
});
