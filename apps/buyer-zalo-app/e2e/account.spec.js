import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';
// The account page, the wallet screen and the contact phones in the Mini App (E12-T02, E12-T03; ADR-034 D2, D3; the mock code is 246810), on the build with the zmp-sdk stand-in at 360 px:
// sign in with Zalo, open "Tài khoản của tôi" from the account bar, see the balance (the mock wallet opens at 200.000 đ), open the wallet screen.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') testInfo.consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.addInitScript((cluster) => {
    if (!localStorage.getItem('mnd-market.cluster')) localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 }));
    window.__zaloStandIn = { accessToken: 'zat_lan', phoneToken: 'pht_900000123' };
  }, EHOME3);
  await serveMiniApp(page, testInfo.offOrigin, BUILDS.zaloStandIn.www);
  await serveMockApi(page, testInfo.api);
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  expect(testInfo.consoleErrors).toEqual([]);
});


test('signed in with Zalo: the account page shows the wallet balance and opens the wallet screen', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/sign-in?returnTo=%2F`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  const bar = page.locator('.app-bar');
  await bar.getByText('Tài khoản', { exact: true }).click();
  await bar.getByRole('link', { name: 'Tài khoản của tôi' }).click();

  await expect(page).toHaveURL(`${BASE}/account`);
  const entry = page.getByRole('region', { name: 'Ví của tôi' });
  await expect(entry.getByText(/200\.000/)).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('account.png'), fullPage: true });

  await entry.getByRole('link', { name: 'Xem ví' }).click();
  await expect(page).toHaveURL(`${BASE}/account/wallet`);
  await expect(page.getByText('Có thể dùng khi thanh toán')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Lịch sử ví' }).getByRole('listitem').first()).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});

test('signed in with Zalo: contact phones: add two, the third is refused by the limit, make primary, verify by code', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/sign-in?returnTo=%2Faccount%2Fcontact-phones`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await expect(page).toHaveURL(`${BASE}/account/contact-phones`);
  const emergency = page.getByRole('region', { name: 'Liên hệ khẩn cấp' });
  await expect(emergency.getByText('Chưa có số nào.')).toBeVisible();
  for (const [name, phone] of [['Mẹ', '0912 345 678'], ['Bố', '0912345679']]) {
    await emergency.getByRole('button', { name: 'Thêm số' }).click();
    await emergency.getByLabel('Tên người liên hệ').fill(name);
    await emergency.getByLabel('Số điện thoại').fill(phone);
    await emergency.getByRole('button', { name: 'Lưu số liên hệ' }).click();
    await expect(emergency.getByText(name, { exact: true })).toBeVisible();
  }
  await expect(emergency.getByText('+84 912 345 678')).toBeVisible();
  await expect(emergency.getByText('Chưa xác minh')).toHaveCount(2);
  await expect(emergency.getByRole('button', { name: 'Thêm số' })).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('contact-phones.png'), fullPage: true });

  await emergency.getByRole('button', { name: 'Đặt làm số chính: Bố' }).click();
  await expect(emergency.getByRole('button', { name: 'Đặt làm số chính: Bố' })).toHaveCount(0);

  await emergency.getByRole('button', { name: 'Xác minh Mẹ' }).click();
  const panel = emergency.getByRole('form', { name: 'Xác minh số +84 912 345 678' });
  await panel.getByRole('button', { name: 'Gửi mã' }).click();
  await panel.getByLabel(/^Mã xác nhận gửi đến/).fill('246810');
  await panel.getByRole('button', { name: 'Xác minh' }).click();
  await expect(emergency.getByText('Đã xác minh')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
});
