import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Stall detail (E02-T03) in the emulated Zalo host, the browser and the mock server both at 21:15.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const NIGHT = new Date('2026-11-23T21:15:00+07:00');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.photos = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(NIGHT);
  await serveMiniApp(page, testInfo.offOrigin);
  await serveMockApi(page, testInfo.api, { now: () => NIGHT, photoLog: testInfo.photos });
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
  // ADR-008 D2 (E02-T17): seating without a count; a pickup-only stall has no delivery note.
  await expect(page.getByText('Có chỗ ngồi tại quầy', { exact: true })).toBeVisible();
  await expect(page.locator('.stall-header__note')).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Món ăn' }).getByRole('listitem')).toHaveCount(12);
  // E02-T11 (ADR-003 D6): the opted-in stall's contact button, never its Zalo user ID.
  await expect(page.getByRole('button', { name: 'Liên hệ qua Zalo' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('zl_mock_');
  expect(await page.content()).not.toContain('zl_mock_');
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
  // E02-T17: no seating and no note set for this stall.
  await expect(page.getByText(/Có chỗ ngồi tại quầy/)).toHaveCount(0);
  await expect(page.locator('.stall-header__note')).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);

  // A stall with seats and a note (E02-T17).
  await page.goto(`${BASE}/stalls/stl_mock_morning`);
  await expect(page.getByText('Có chỗ ngồi tại quầy · 12 chỗ')).toBeVisible();
  await expect(page.locator('.stall-header__note')).toHaveText('Ghi chú giao hàng: Giao tận cửa căn hộ trong 20 phút.');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});

// E02-T18 (ADR-008 D3, D4): the same gallery and viewer in the Mini App, from the public photo host.
test('night: stall photos and the full-screen viewer, at 360 px', async ({ page }, testInfo) => {
  const photoLog = testInfo.photos;
  await page.goto(`${BASE}/clusters`);
  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await expect(page.getByRole('list', { name: 'Món ăn' })).toBeVisible();
  await page.goto(`${BASE}/stalls/stl_mock_morning`);
  const thumbnails = page.getByRole('region', { name: 'Ảnh gian hàng' }).getByRole('button');
  await expect(thumbnails).toHaveCount(3);
  await expect
    .poll(() => page.locator('.stall-photos__image').evaluateAll((images) => images.every((img) => img.complete && img.naturalWidth > 0)))
    .toBe(true);
  expect(photoLog.filter((call) => call.apiKey || call.authorization)).toEqual([]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

  await thumbnails.nth(2).click();
  const viewer = page.getByRole('dialog', { name: 'Ảnh gian hàng Bếp Cô Ba' });
  await expect(viewer.getByText('Ảnh 3 / 3')).toBeVisible();
  await viewer.getByRole('button', { name: 'Ảnh trước' }).click();
  await expect(viewer.getByText('Ảnh 2 / 3')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await viewer.getByRole('button', { name: 'Đóng' }).click();
  await expect(viewer).toHaveCount(0);
  await expect(thumbnails.nth(1)).toBeFocused();

  await page.goto(`${BASE}/stalls/stl_mock_dessert`);
  await expect(page.getByRole('heading', { level: 1, name: 'Chè Cô Tư' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ảnh gian hàng' })).toHaveCount(0);
});

// E03-T02 (ADR-015 D3): the stall's seller rating from the built store summary, one spoken label.
test('stall rating: the lunch stall shows its average and count at 360 px; a stall nobody rated says so', async ({ page }) => {
  await page.goto(`${BASE}/clusters`);
  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await page.goto(`${BASE}/stalls/stl_mock_lunch`);
  await expect(page.getByRole('img', { name: '4,5 trên 5, 37 đánh giá' })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.goto(`${BASE}/stalls/stl_mock_evening`);
  await expect(page.getByRole('img', { name: 'Chưa có đánh giá' })).toBeVisible();
});
