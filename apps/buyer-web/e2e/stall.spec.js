import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';

// Stall detail (E02-T03) against the production build, /api answered by the provisional mock (E19-T04,
// R8), with the browser and the mock server both at 12:30 market time.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await page.addInitScript((cluster) => localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 })), EHOME3);
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.consoleErrors).toEqual([]);
  expect(testInfo.api.filter((call) => call.apiKey !== 'pk_e2e_placeholder')).toEqual([]);
});

const titles = (page) => page.getByRole('list', { name: 'Món ăn' }).getByRole('heading', { level: 3 }).allTextContents();

test('from a listing to the stall page: profile and menu, without sideways scroll', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Cơm Nhà Lan' }).first().click();
  await expect(page).toHaveURL(/\/stalls\/stl_mock_lunch$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeVisible();
  await expect(page.getByText('Hôm nay mở cửa 10:00 – 14:00')).toBeVisible();
  // ADR-008 D1 (E02-T16): self-delivery inside the stall's cluster.
  await expect(page.getByRole('list', { name: 'Cách nhận món' }).getByRole('listitem')).toHaveText(['Giao trong Ehome 3']);
  await expect.poll(() => titles(page)).toHaveLength(5);
  await expect(page).toHaveTitle('Cơm Nhà Lan · MND Market');
  const stallListings = testInfo.api.filter((c) => c.path.includes('stallId=')).map((c) => new URL(c.path, 'http://x').searchParams);
  expect(stallListings.map((p) => [p.get('stallId'), p.get('at')])).toEqual([['stl_mock_lunch', '12:30']]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('stall-open.png'), fullPage: true });

  // Back returns to home.
  await page.goBack();
  await expect(page.getByRole('heading', { level: 2, name: 'Bữa trưa' })).toBeVisible();
});

test('a closed stall shows its hours and menu; an unknown stall is not found', async ({ page }, testInfo) => {
  await page.goto('/stalls/stl_mock_morning');
  await expect(page.getByText('Gian hàng chưa mở bán lúc này. Bạn có thể đặt món trong giờ mở cửa 05:30 – 10:30.')).toBeVisible();
  await expect.poll(() => titles(page)).toHaveLength(5);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('stall-closed.png'), fullPage: true });

  await page.goto('/stalls/stl_missing');
  await expect(page.getByRole('heading', { level: 1, name: 'Không tìm thấy gian hàng' })).toBeVisible();
  // The 404 is the expected answer here, not a page error.
  testInfo.consoleErrors = testInfo.consoleErrors.filter((e) => !/404/.test(e));
});
