import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Cart (E02-T04, ADR-005) in the emulated Zalo host at 21:15, under the basename, at 360 px.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const NIGHT = new Date('2026-11-23T21:15:00+07:00');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(NIGHT);
  await serveMiniApp(page, testInfo.offOrigin);
  await serveMockApi(page, testInfo.api, { now: () => NIGHT });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  expect(testInfo.consoleErrors).toEqual([]);
});

test('night: add from the stall and see the cart under the basename', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/clusters`);
  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await page.goto(`${BASE}/stalls/stl_mock_evening`);
  await page.getByRole('button', { name: 'Thêm Cháo lòng vào giỏ' }).click();
  await page.getByRole('link', { name: 'Giỏ hàng 1 món' }).click();
  await expect(page).toHaveURL(`${BASE}/cart`);
  await expect(page.getByRole('list', { name: 'Món trong giỏ' }).getByRole('listitem')).toHaveCount(1);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('cart-night.png'), fullPage: true });
});
