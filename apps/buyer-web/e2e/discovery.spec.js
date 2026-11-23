import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';

// Home discovery (E02-T02) against the production build, /api answered by the provisional mock, with the
// browser clock fixed at 12:30 market time (the lunch slot).
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await page.addInitScript((cluster) => localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 })), EHOME3);
  await serveMockApi(page, testInfo.api);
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
  expect(listings(testInfo).map((p) => [p.get('categoryId'), p.get('at')])).toEqual([['cat_mock_rice', '12:30']]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('home-lunch.png'), fullPage: true });

  await page.getByRole('button', { name: 'Ăn vặt' }).click();
  await expect(page).toHaveURL(/\?category=cat_mock_snacks$/);
  await page.getByRole('searchbox', { name: 'Tìm món hoặc gian hàng' }).fill('banh');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\?category=cat_mock_snacks&q=banh$/);
  await expect.poll(() => titles(page)).toEqual(['Bánh flan', 'Bánh tráng trộn']);
  expect(listings(testInfo).map((p) => p.get('q'))).toEqual([null, null, 'banh']);

  // The URL is the state: a reload shows the same list.
  await page.reload();
  await expect.poll(() => titles(page)).toEqual(['Bánh flan', 'Bánh tráng trộn']);
  await expect(page.getByRole('searchbox')).toHaveValue('banh');
});

test('all categories: twenty cards, then "Xem thêm" loads the rest', async ({ page }) => {
  await page.goto('/?category=all');
  await expect.poll(() => titles(page)).toHaveLength(20);
  await page.getByRole('button', { name: 'Xem thêm' }).click();
  await expect.poll(() => titles(page)).toHaveLength(22);
  await expect(page.getByRole('button', { name: 'Xem thêm' })).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});
