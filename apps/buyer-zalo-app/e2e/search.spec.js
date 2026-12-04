import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Storefront search (E10-T03, ADR-030) in the emulated Zalo host, /api answered by the mock (the built `GET /search`). Strict: any
// console error fails, and the one expected `404` (the backend switch is off) is named. The root URL has no trailing slash.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EXPECTED_404 = /^Failed to load resource: .* 404 .*\/api\/search\?q=com&channelId=sc_mock_ehome3&page=0&limit=20$/;

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  // The 404 rule matches the resource URL, which Chromium keeps in the location, not in the text (as returns.spec does).
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(`${message.text()} ${message.location().url}`));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await serveMiniApp(page, testInfo.offOrigin);
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  expect(testInfo.consoleErrors.filter((text) => !(testInfo.expect404 && EXPECTED_404.test(text)))).toEqual([]);
  expect(testInfo.api.filter((call) => call.apiKey !== 'pk_e2e_placeholder')).toEqual([]);
});

const searches = (testInfo) => testInfo.api.filter((c) => c.path.startsWith('/api/search')).map((c) => new URL(c.path, 'http://x').searchParams);
const titles = (page) => page.getByRole('list', { name: 'Kết quả tìm kiếm' }).getByRole('heading', { level: 3 }).allTextContents();

async function chooseCluster(page) {
  await page.goto(`${BASE}/clusters`);
  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Bữa trưa' })).toBeVisible();
}

test('the home entry reads nothing while typing, Enter opens /search?q= under the basename, and a result opens its stall', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await chooseCluster(page);
  await page.getByRole('searchbox', { name: 'Tìm trong toàn chợ' }).fill('che');
  await page.waitForTimeout(600);
  expect(searches(testInfo)).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${BASE}/search?q=che`);
  await expect.poll(async () => (await titles(page)).length).toBeGreaterThan(5);
  expect(searches(testInfo).map((p) => Object.fromEntries(p))).toEqual([{ q: 'che', channelId: 'sc_mock_ehome3', page: '0', limit: '20' }]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('link', { name: 'Xem gian hàng' }).first().click();
  await expect(page).toHaveURL(/\/stalls\/stl_mock_/);
});

test('a short text sends nothing, and the pager keeps page=2 in the URL across a reload', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await chooseCluster(page);
  await page.goto(`${BASE}/search?q=a`);
  await expect(page.getByText('Nhập ít nhất 2 ký tự để tìm kiếm.')).toBeVisible();
  expect(searches(testInfo)).toEqual([]);
  await page.goto(`${BASE}/search?q=th%E1%BB%AD%20nghi%E1%BB%87m`);
  await expect.poll(async () => (await titles(page)).length).toBe(20);
  await page.getByRole('button', { name: 'Trang sau' }).click();
  await expect(page).toHaveURL(/page=2$/);
  await expect(page.getByText('Trang 2 / 3')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Trang 2 / 3')).toBeVisible();
});

test('with the backend switch off the page says search is unavailable and links home', async ({ page }, testInfo) => {
  testInfo.expect404 = true;
  await serveMockApi(page, testInfo.api, { now: () => LUNCH, search: false });
  await chooseCluster(page);
  await page.goto(`${BASE}/search?q=com`);
  await expect(page.getByText('Tìm kiếm chưa khả dụng')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Về trang chủ' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
});

// E12-T04 slice 1 (backend ADR-094): the category chips filter the results through `categoryId`, kept in the URL.
test('the category chips put categoryId in the URL, send it, reset the page and survive a reload; "Tất cả" removes it', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await chooseCluster(page);
  await page.goto(`${BASE}/search?q=c%C6%A1m`);
  await expect.poll(async () => (await titles(page)).length).toBeGreaterThan(0);
  const all = await titles(page);
  await page.getByRole('button', { name: 'Cơm', exact: true }).click();
  await expect(page).toHaveURL(`${BASE}/search?q=c%C6%A1m&categoryId=cat_mock_rice`);
  await expect.poll(() => searches(testInfo).at(-1)?.get('categoryId')).toBe('cat_mock_rice');
  await expect(page.getByRole('button', { name: 'Cơm', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect((await titles(page)).length).toBeLessThanOrEqual(all.length);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Cơm', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Tất cả', exact: true }).click();
  await expect(page).toHaveURL(`${BASE}/search?q=c%C6%A1m`);
});

test('before the category index is built, a filtered search is an empty page explained neutrally, and "Xóa bộ lọc" brings the results back', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH, searchCategoryIndex: false });
  await chooseCluster(page);
  await page.goto(`${BASE}/search?q=c%C6%A1m&categoryId=cat_mock_rice`);
  await expect(page.getByText('Chưa có kết quả cho “cơm” trong danh mục này')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  await expect(page).toHaveURL(`${BASE}/search?q=c%C6%A1m`);
  await expect.poll(async () => (await titles(page)).length).toBeGreaterThan(0);
});
