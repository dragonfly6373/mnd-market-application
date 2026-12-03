import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';

// Home discovery (E02-T02) against the production build, /api answered by the provisional mock, with the
// browser and the mock server at the same fixed market time (12:30, the lunch slot, unless a test moves it).
// The cluster-wide list shows only the stalls open at that time (backend ADR-051 D3).
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const AFTERNOON = new Date('2026-11-23T17:00:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.clock = LUNCH;
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await page.addInitScript((cluster) => localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 })), EHOME3);
  await serveMockApi(page, testInfo.api, { now: () => testInfo.clock });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.consoleErrors).toEqual([]);
  expect(testInfo.api.filter((call) => call.apiKey !== 'pk_e2e_placeholder')).toEqual([]);
});

const listings = (testInfo) => testInfo.api.filter((c) => c.path.includes('/listings')).map((c) => new URL(c.path, 'http://x').searchParams);
const titles = (page) => page.getByRole('list', { name: 'Món ăn' }).getByRole('heading', { level: 3 }).allTextContents();

test('lunch: the slot heading and default chip, one request, then filters in the URL, without sideways scroll', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2, name: 'Bữa trưa' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cơm', pressed: true })).toBeVisible();
  await expect.poll(() => titles(page)).toHaveLength(4);
  await expect.poll(() => listings(testInfo).map((p) => [p.get('categoryId'), p.get('at')])).toEqual([['cat_mock_rice', '12:30']]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('home-lunch.png'), fullPage: true });

  await page.getByRole('button', { name: 'Bún, phở' }).click();
  await expect(page).toHaveURL(/\?category=cat_mock_noodles$/);
  await page.getByRole('searchbox', { name: 'Tìm món hoặc gian hàng' }).fill('pho');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\?category=cat_mock_noodles&q=pho$/);
  await expect.poll(() => titles(page)).toEqual(['Phở bò tái']);
  // The search request is debounced: wait for it to be recorded instead of reading the log at once.
  await expect.poll(() => listings(testInfo).map((p) => p.get('q'))).toEqual([null, null, 'pho']);

  // The URL is the state: a reload shows the same list.
  await page.reload();
  await expect.poll(() => titles(page)).toEqual(['Phở bò tái']);
  await expect(page.getByRole('searchbox', { name: 'Tìm món hoặc gian hàng' })).toHaveValue('pho');
});

test('all categories at 17:00: twenty cards from the two open stalls, then "Xem thêm" loads the rest', async ({ page }, testInfo) => {
  testInfo.clock = AFTERNOON;
  await page.clock.setFixedTime(AFTERNOON);
  await page.goto('/?category=all');
  await expect.poll(() => titles(page)).toHaveLength(20);
  await page.getByRole('button', { name: 'Xem thêm' }).click();
  await expect.poll(() => titles(page)).toHaveLength(22);
  await expect(page.getByRole('button', { name: 'Xem thêm' })).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

// E02-T20: while the categories load, the row keeps its place with empty chip outlines and no control, so
// the fulfillment chips below it do not move when the chips arrive (ADR-010 D4, CLS 0).
test('the category row keeps its height while the categories load, and nothing below it moves', async ({ page }, testInfo) => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route(/\/api\/categories/, async (route) => {
    await held;
    await route.fallback();
  });
  const boxes = () =>
    page.evaluate(() => Object.fromEntries(['.chip-group--scroll', '[aria-label="Cách nhận món"]'].map((s) => [s, document.querySelector(s).getBoundingClientRect().toJSON()])));

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Giao tận nơi' })).toBeVisible();
  await expect(page.locator('.chip--placeholder')).toHaveCount(3);
  await expect(page.getByRole('group', { name: 'Danh mục món' })).toHaveCount(0);
  expect(await page.locator('.chip-group--scroll').getAttribute('aria-hidden')).toBe('true');
  expect(await page.locator('.chip-group--scroll button').count()).toBe(0);
  await page.evaluate(() => document.fonts.ready);
  const loading = await boxes();
  await page.screenshot({ path: testInfo.outputPath('home-categories-loading.png') });

  release();
  await expect(page.getByRole('button', { name: 'Cơm', pressed: true })).toBeVisible();
  await expect.poll(() => titles(page)).toHaveLength(4);
  const loaded = await boxes();
  expect(loaded['.chip-group--scroll'].height).toBe(loading['.chip-group--scroll'].height);
  expect(loaded['[aria-label="Cách nhận món"]'].y).toBe(loading['[aria-label="Cách nhận món"]'].y);
  expect(await axeViolations(page)).toEqual([]);
});
