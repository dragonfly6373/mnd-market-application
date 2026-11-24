import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Stall detail (E02-T03) in the emulated Zalo host, the browser and the mock server both at 21:15.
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
  expect(testInfo.api.filter((call) => call.apiKey !== 'pk_e2e_placeholder')).toEqual([]);
});

test('night: a stall from home under the basename, at 360 px', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/clusters`);
  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await page.getByRole('link', { name: 'Ăn Vặt Bé Na' }).first().click();
  await expect(page).toHaveURL(`${BASE}/stalls/stl_mock_evening`);
  await expect(page.getByRole('heading', { level: 1, name: 'Ăn Vặt Bé Na' })).toBeVisible();
  await expect(page.getByText('Đang bán')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Món ăn' }).getByRole('listitem')).toHaveCount(12);
  await expect(page.locator('body')).not.toContainText('zl_mock_');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('stall-night.png'), fullPage: true });
});

test('night: a self-delivering stall names its cluster as the delivery area (ADR-008 D1)', async ({ page }) => {
  await page.goto(`${BASE}/clusters`);
  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await expect(page.getByRole('list', { name: 'Món ăn' })).toBeVisible();
  await page.goto(`${BASE}/stalls/stl_mock_dessert`);
  await expect(page.getByRole('heading', { level: 1, name: 'Chè Cô Tư' })).toBeVisible();
  const modes = page.getByRole('list', { name: 'Cách nhận món' }).getByRole('listitem');
  await expect(modes).toHaveText(['Tự đến lấy', 'Giao trong Ehome 3']);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});
