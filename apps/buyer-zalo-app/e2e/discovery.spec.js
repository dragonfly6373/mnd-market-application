import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Home discovery (E02-T02) in the emulated Zalo host at a fixed 07:45 market time (the morning slot).
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const MORNING = new Date('2026-11-23T07:45:00+07:00');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(MORNING);
  await serveMiniApp(page, testInfo.offOrigin);
  await serveMockApi(page, testInfo.api, { now: () => MORNING });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  expect(testInfo.consoleErrors).toEqual([]);
  expect(testInfo.api.filter((call) => call.apiKey !== 'pk_e2e_placeholder')).toEqual([]);
});

test('morning: default chip, listings, a filter in the URL under the basename, at 360 px', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/clusters`);
  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Bữa sáng và cà phê' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ăn sáng', pressed: true })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Món ăn' }).getByRole('listitem')).toHaveCount(2);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('home-morning.png'), fullPage: true });

  await page.getByRole('button', { name: 'Tự đến lấy' }).click();
  await expect(page).toHaveURL(`${BASE}?fulfillment=pickup`);
  const params = testInfo.api.filter((c) => c.path.includes('/listings')).map((c) => new URL(c.path, 'http://x').searchParams);
  await expect.poll(() => testInfo.api.filter((c) => c.path.includes('/listings')).length).toBe(2);
  expect(params[0].get('at')).toBe('07:45');
});

// E02-T20: while the categories load, the row keeps its place with empty chip outlines and no control, so
// the fulfillment chips below it do not move when the chips arrive.
test('the category row keeps its height while the categories load, and nothing below it moves', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/clusters`);
  await expect(page.getByRole('button', { name: /^Ehome 3/ })).toBeVisible();
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route(/\/api\/categories/, async (route) => {
    await held;
    await route.fallback();
  });
  const boxes = () =>
    page.evaluate(() => Object.fromEntries(['.chip-group--scroll', '[aria-label="Cách nhận món"]'].map((s) => [s, document.querySelector(s).getBoundingClientRect().toJSON()])));

  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await expect(page.getByRole('button', { name: 'Tự đến lấy' })).toBeVisible();
  await expect(page.locator('.chip--placeholder')).toHaveCount(3);
  await expect(page.getByRole('group', { name: 'Danh mục món' })).toHaveCount(0);
  expect(await page.locator('.chip-group--scroll').getAttribute('aria-hidden')).toBe('true');
  expect(await page.locator('.chip-group--scroll button').count()).toBe(0);
  await page.evaluate(() => document.fonts.ready);
  const loading = await boxes();
  await page.screenshot({ path: testInfo.outputPath('home-categories-loading.png') });

  release();
  await expect(page.getByRole('button', { name: 'Ăn sáng', pressed: true })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Món ăn' }).getByRole('listitem')).toHaveCount(2);
  const loaded = await boxes();
  expect(loaded['.chip-group--scroll'].height).toBe(loading['.chip-group--scroll'].height);
  expect(loaded['[aria-label="Cách nhận món"]'].y).toBe(loading['[aria-label="Cách nhận món"]'].y);
  expect(await axeViolations(page)).toEqual([]);
});
