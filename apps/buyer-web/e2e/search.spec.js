import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';

// Storefront search (E10-T03, ADR-030) against the production build, /api answered by the mock (the built `GET /search`). Strict: any
// console error fails, and the one expected `404` (the backend switch is off) is named.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const EXPECTED_404 = /^Failed to load resource: .* 404 .*\/api\/search\?q=com&channelId=sc_mock_ehome3&page=0&limit=20$/;

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  // The 404 rule matches the resource URL, which Chromium keeps in the location, not in the text (as returns.spec does).
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(`${message.text()} ${message.location().url}`));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await page.addInitScript((cluster) => localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 })), EHOME3);
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.consoleErrors.filter((text) => !(testInfo.expect404 && EXPECTED_404.test(text)))).toEqual([]);
  expect(testInfo.api.filter((call) => call.apiKey !== 'pk_e2e_placeholder')).toEqual([]);
});

const searches = (testInfo) => testInfo.api.filter((c) => c.path.startsWith('/api/search')).map((c) => new URL(c.path, 'http://x').searchParams);
const titles = (page) => page.getByRole('list', { name: 'Kết quả tìm kiếm' }).getByRole('heading', { level: 3 }).allTextContents();

test('the bar under the header reads nothing while typing, Enter opens /search?q=, and a result opens its stall', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2, name: 'Bữa trưa' })).toBeVisible();
  const bar = page.getByRole('searchbox', { name: 'Tìm trong toàn chợ' });
  await bar.fill('che');
  await page.waitForTimeout(600);
  expect(searches(testInfo)).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=che$/);
  await expect.poll(async () => (await titles(page)).length).toBeGreaterThan(5);
  expect(searches(testInfo).map((p) => Object.fromEntries(p))).toEqual([{ q: 'che', channelId: 'sc_mock_ehome3', page: '0', limit: '20' }]);
  // The results page has one search box, and no sideways scroll at phone width.
  await expect(page.getByRole('searchbox')).toHaveCount(1);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('link', { name: 'Xem gian hàng' }).first().click();
  await expect(page).toHaveURL(/\/stalls\/stl_mock_/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('a short text asks for two characters and sends nothing; the URL is the state across a reload', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await page.goto('/search?q=a');
  await expect(page.getByText('Nhập ít nhất 2 ký tự để tìm kiếm.')).toBeVisible();
  expect(searches(testInfo)).toEqual([]);
  await page.getByRole('searchbox', { name: 'Tìm trong toàn chợ' }).fill('bun');
  // The pause commits the text into the URL (debounced).
  await expect(page).toHaveURL(/\/search\?q=bun$/);
  await expect.poll(() => titles(page)).toContain('Bún riêu cua');
  await page.reload();
  await expect.poll(() => titles(page)).toContain('Bún riêu cua');
  await expect(page.getByRole('searchbox', { name: 'Tìm trong toàn chợ' })).toHaveValue('bun');
});

test('three pages of 20: "Trang sau" puts page=2 in the URL and a reload stays on it', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await page.goto('/search?q=th%E1%BB%AD%20nghi%E1%BB%87m');
  await expect.poll(async () => (await titles(page)).length).toBe(20);
  await expect(page.getByText('Trang 1 / 3')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Trang trước' })).toBeDisabled();
  await page.getByRole('button', { name: 'Trang sau' }).click();
  await expect(page).toHaveURL(/page=2$/);
  await expect(page.getByText('Trang 2 / 3')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Trang 2 / 3')).toBeVisible();
  expect(searches(testInfo).map((p) => p.get('page'))).toEqual(['0', '1', '1']);
});

test('with the backend switch off the page says search is unavailable and links home', async ({ page }, testInfo) => {
  testInfo.expect404 = true;
  await serveMockApi(page, testInfo.api, { now: () => LUNCH, search: false });
  await page.goto('/search?q=com');
  await expect(page.getByText('Tìm kiếm chưa khả dụng')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Về trang chủ' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  expect(searches(testInfo)).toHaveLength(1);
});

// E12-T04 slice 1 (backend ADR-094): the category chips filter the results through `categoryId`, kept in the URL.
test('the category chips put categoryId in the URL, send it, reset the page and survive a reload; "Tất cả" removes it', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await page.goto('/search?q=c%C6%A1m&page=1');
  await expect.poll(async () => (await titles(page)).length).toBeGreaterThan(0);
  const all = await titles(page);
  await page.getByRole('button', { name: 'Cơm', exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=c%C6%A1m&categoryId=cat_mock_rice$/);
  await expect.poll(() => searches(testInfo).at(-1)?.get('categoryId')).toBe('cat_mock_rice');
  await expect(page.getByRole('button', { name: 'Cơm', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect((await titles(page)).length).toBeLessThanOrEqual(all.length);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Cơm', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Tất cả', exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=c%C6%A1m$/);
});

test('before the category index is built, a filtered search is an empty page explained neutrally, and "Xóa bộ lọc" brings the results back', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH, searchCategoryIndex: false });
  await page.goto('/search?q=c%C6%A1m&categoryId=cat_mock_rice');
  await expect(page.getByText('Chưa có kết quả cho “cơm” trong danh mục này')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=c%C6%A1m$/);
  await expect.poll(async () => (await titles(page)).length).toBeGreaterThan(0);
});

const openSearch = (page, query) => page.goto(`/search?q=${query}`);

// E12-T04 slice 2 (backend ADR-095): the price on a hit, and the price range kept in the URL. No region control, and no regionId is sent.
test('a hit shows its price, and none shows "0 ₫"; no price filter and no regionId is sent without a choice', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await openSearch(page, 'c%C6%A1m');
  await expect.poll(async () => (await titles(page)).length).toBeGreaterThan(0);
  const cards = page.getByRole('list', { name: 'Kết quả tìm kiếm' }).getByRole('article');
  await expect(cards.first().getByText(/₫/)).toBeVisible();
  await expect(page.getByText(/(^|\s)0\s₫/)).toHaveCount(0);
  expect(searches(testInfo).every((p) => !p.has('minPrice') && !p.has('maxPrice') && !p.has('regionId'))).toBe(true);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});

test('the price range goes to the URL as whole VND, resets the page, survives a reload, and "Xóa bộ lọc" clears it', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await openSearch(page, 'th%E1%BB%AD%20nghi%E1%BB%87m&page=2');
  await expect(page.getByText('Trang 2 / 3')).toBeVisible();
  await page.getByLabel('Giá từ (₫)', { exact: true }).fill('1.000.000');
  await page.getByLabel('Giá đến (₫)', { exact: true }).fill('2000000');
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await expect(page).toHaveURL(/minPrice=1000000&maxPrice=2000000$/);
  await expect.poll(() => searches(testInfo).at(-1)?.get('minPrice')).toBe('1000000');
  expect(searches(testInfo).at(-1).get('page')).toBe('0');
  expect(searches(testInfo).at(-1).has('regionId')).toBe(false);
  await expect(page.getByText('Chưa có kết quả cho “thử nghiệm” với bộ lọc này')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.reload();
  await expect(page.getByLabel('Giá từ (₫)', { exact: true })).toHaveValue('1000000');
  await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  await expect(page).not.toHaveURL(/minPrice|maxPrice/);
  await expect.poll(async () => (await titles(page)).length).toBe(20);
});

test('a wrong range is refused in words and nothing is sent', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await openSearch(page, 'c%C6%A1m');
  await expect.poll(async () => (await titles(page)).length).toBeGreaterThan(0);
  const sent = searches(testInfo).length;
  await page.getByLabel('Giá từ (₫)', { exact: true }).fill('90000');
  await page.getByLabel('Giá đến (₫)', { exact: true }).fill('1000');
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Giá từ phải nhỏ hơn hoặc bằng giá đến.');
  await page.getByLabel('Giá đến (₫)', { exact: true }).fill('abc');
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Nhập số tiền là số nguyên, không âm.');
  expect(await axeViolations(page)).toEqual([]);
  expect(searches(testInfo)).toHaveLength(sent);
});

test('a channel without a region link: no price on a hit, and a price filter is a neutral empty page', async ({ page }, testInfo) => {
  await serveMockApi(page, testInfo.api, { now: () => LUNCH, searchRegionLinked: false });
  await openSearch(page, 'c%C6%A1m');
  await expect.poll(async () => (await titles(page)).length).toBeGreaterThan(0);
  await expect(page.getByRole('list', { name: 'Kết quả tìm kiếm' }).getByText(/₫/)).toHaveCount(0);
  await page.getByLabel('Giá từ (₫)', { exact: true }).fill('0');
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await expect(page.getByText('Chưa có kết quả cho “cơm” với bộ lọc này')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
