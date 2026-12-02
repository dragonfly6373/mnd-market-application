import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Pending surveys in the Mini App at 360 px (E04-T02, ADR-016 D2, D3, D8): sign in with Zalo with the page as
// `returnTo` (the session lives in memory, so no reload after sign-in), see the list, skip one behind the confirmation,
// and reach the page again from the account bar.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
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

test('pending surveys: sign in, the list, skip one, and the account bar', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/sign-in?returnTo=%2Fsurveys`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await expect(page).toHaveURL(`${BASE}/surveys`);
  const list = page.getByRole('list', { name: 'Khảo sát' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByText('Cơm Nhà Lan')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('surveys.png'), fullPage: true });

  await page.getByRole('button', { name: 'Bỏ qua khảo sát Góp ý nhanh' }).click();
  await page.getByRole('dialog', { name: 'Bỏ qua khảo sát?' }).getByRole('button', { name: 'Bỏ qua' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);

  const bar = page.locator('.app-bar');
  await bar.getByText('Tài khoản').click();
  await bar.getByRole('link', { name: 'Khảo sát' }).click();
  await expect(page).toHaveURL(`${BASE}/surveys`);
});
