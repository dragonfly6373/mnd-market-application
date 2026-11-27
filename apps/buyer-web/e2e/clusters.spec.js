import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi, storedKeys } from './checks.js';

// The cluster picker (E02-T01, SAD §4 J1) against the production build, with /api answered by the
// mock in the built backend shape (E19-T04; no backend runs in these checks). ADR-003 D2: every request
// carries the key.
const ALPHABETICAL = ['Cityland Park Hills', 'Ehome 3', 'Ehome 5', 'Sunview Town'];
const NEAR_EHOME3 = { latitude: 10.7446, longitude: 106.614 };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await serveMockApi(page, testInfo.api);
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  const expected = testInfo.expectedConsoleErrors ?? [];
  expect(testInfo.consoleErrors.filter((text) => !expected.some((pattern) => pattern.test(text)))).toEqual([]);
  expect(testInfo.api.length).toBeGreaterThan(0);
  expect(testInfo.api.filter((call) => call.apiKey !== 'pk_e2e_placeholder')).toEqual([]);
});

const clusterNames = (page) => page.getByRole('list', { name: 'Danh sách chợ' }).locator('.cluster-option__name').allTextContents();

test('first visit: picker by name; choosing a cluster stores it, survives a reload, and can be changed', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/clusters$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Chọn chợ của bạn' })).toBeVisible();
  await expect.poll(() => clusterNames(page)).toEqual(ALPHABETICAL);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('picker.png'), fullPage: true });

  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ehome 3' })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Ehome 3' })).toBeVisible();
  expect(await storedKeys(page)).toEqual(['mnd-market.cluster']);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('home.png'), fullPage: true });
  // The reload re-read the stored cluster once.
  expect(testInfo.api.map((c) => c.path)).toContain('/api/local-market/clusters/cl_mock_ehome3');

  await page.getByRole('link', { name: 'Chợ: Ehome 3. Đổi chợ' }).click();
  await expect(page.getByRole('button', { name: /^Ehome 3/ })).toHaveAttribute('aria-current', 'true');
});

test.describe('with location allowed', () => {
  test.use({ geolocation: NEAR_EHOME3, permissions: ['geolocation'] });

  test('lists only the clusters covering the buyer, nearest first, and back to all', async ({ page }, testInfo) => {
    await page.goto('/clusters');
    await expect.poll(() => clusterNames(page)).toEqual(ALPHABETICAL);
    await page.getByRole('button', { name: 'Dùng vị trí của tôi' }).click();
    await expect.poll(() => clusterNames(page)).toEqual(['Ehome 3']);
    await expect(page.getByRole('status').filter({ hasText: 'gần nhất trước' })).toBeVisible();
    await expect(page.locator('.cluster-option__distance')).toHaveText(/^\d+ m$/);
    expect(testInfo.api.map((c) => c.path)).toContain('/api/local-market/clusters?lat=10.7446&lng=106.614');
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(await axeViolations(page)).toEqual([]);

    await page.getByRole('button', { name: 'Xem tất cả chợ' }).click();
    await expect.poll(() => clusterNames(page)).toEqual(ALPHABETICAL);
    // The location is never stored.
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain('10.74');
  });
});

test('location refused: the list stays by name, with an explanation', async ({ page }) => {
  await page.goto('/clusters');
  await expect.poll(() => clusterNames(page)).toEqual(ALPHABETICAL);
  await page.getByRole('button', { name: 'Dùng vị trí của tôi' }).click();
  await expect(page.getByText('Bạn chưa cho phép dùng vị trí. Danh sách được xếp theo tên.')).toBeVisible();
  expect(await clusterNames(page)).toEqual(ALPHABETICAL);
});

test('a stored cluster the backend no longer returns is cleared, with a notice', async ({ page }, testInfo) => {
  // Chrome logs the deliberate 404 response itself; that line, and only that, is expected.
  testInfo.expectedConsoleErrors = [/^Failed to load resource: the server responded with a status of 404 \(Not Found\)$/];
  await page.goto('/clusters');
  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ehome 3' })).toBeVisible();
  await page.route(/\/api\/local-market\/clusters\/cl_mock_ehome3$/, (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ data: null, meta: null, errors: [{ code: 'NOT_FOUND', message: 'x' }] }) }),
  );
  await page.reload();
  await expect(page.getByText('Chợ Ehome 3 không còn hoạt động. Vui lòng chọn chợ khác.')).toBeVisible();
  await expect(page).toHaveURL(/\/clusters$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mnd-market.cluster')).state.cluster)).toBeNull();
});
