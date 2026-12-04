import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';
// The account page and the wallet screen in the Mini App (E12-T02; ADR-034 D2), on the build with the zmp-sdk stand-in at 360 px:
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
  await bar.getByText('Tài khoản').click();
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
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});
