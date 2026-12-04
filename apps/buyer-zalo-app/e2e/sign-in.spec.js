import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi, storedKeys } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Sign-in inside Zalo (E02-T09, ADR-012) on the build with the zmp-sdk stand-in, at 360 px, against the
// provisional `POST /auth/zalo-mini-app` mock (backend E02-T25 not built; R20 pending).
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
  expect(testInfo.consoleErrors).toEqual([]);
});

test('signs in from the account bar, then again on the same device without the phone, and signs out', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/stalls/stl_mock_lunch`);
  const bar = page.locator('.app-bar');
  await bar.getByRole('link', { name: 'Đăng nhập' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập' })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('sign-in.png'), fullPage: true });

  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await expect(page).toHaveURL(`${BASE}/stalls/stl_mock_lunch`);
  await expect(bar.getByText('Tài khoản', { exact: true })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('signed-in.png') });

  // Only the device token is kept, beside the cluster and carts; no Zalo, phone, or session token.
  expect(await storedKeys(page)).toContain('mnd-market.zalo-device');
  const stored = await page.evaluate(() => Object.values(localStorage).join('\n'));
  expect(stored).not.toMatch(/zat_|pht_|ses_mock/);
  const signIns = () => testInfo.api.filter((c) => c.path === '/api/auth/zalo-mini-app');
  expect(signIns()).toHaveLength(1);
  expect(testInfo.api.some((c) => /zat_|pht_|dev_mock|ses_mock/.test(c.path))).toBe(false);

  // A new visit (the session is in memory only): the kept device token, and the phone is not asked. Were it
  // asked, this phone token would be refused (`400 invalidPhoneToken`) and the sign-in would not finish.
  await page.reload();
  await page.evaluate(() => {
    window.__zaloStandIn.phoneToken = 'pht_should_not_be_asked';
  });
  await bar.getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await expect(bar.getByText('Tài khoản', { exact: true })).toBeVisible();

  await bar.getByText('Tài khoản', { exact: true }).click();
  await bar.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(bar.getByRole('link', { name: 'Đăng nhập' })).toBeVisible();
  expect(await storedKeys(page)).not.toContain('mnd-market.zalo-device');
});

test('a phone that belongs to another account: signed in, the identity link offer, then "Để sau" returns', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    window.__zaloStandIn = { accessToken: 'zat_minh', phoneToken: 'pht_900000001' };
  });
  await page.goto(`${BASE}/sign-in?returnTo=%2Fcart`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  // E02-T36, ADR-014: the offer replaces the old "belongs to another account" notice.
  await expect(page.getByText('Bạn đã đăng nhập bằng Zalo.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Liên kết với tài khoản MND Market của bạn' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gửi mã xác nhận' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Để sau' })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('sign-in-link-offer.png'), fullPage: true });
  await page.getByRole('button', { name: 'Để sau' }).click();
  await expect(page).toHaveURL(`${BASE}/cart`);
});

test('a phone that belongs to another account: "Gửi mã xác nhận" reaches the code step', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    window.__zaloStandIn = { accessToken: 'zat_minh', phoneToken: 'pht_900000001' };
  });
  await page.goto(`${BASE}/sign-in?returnTo=%2Fcart`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await page.getByRole('button', { name: 'Gửi mã xác nhận' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Nhập mã xác nhận' })).toBeVisible();
  await expect(page.getByLabel('Mã xác nhận')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('sign-in-link-code.png'), fullPage: true });
  await page.getByRole('button', { name: 'Để sau' }).click();
  await expect(page).toHaveURL(`${BASE}/cart`);
});
