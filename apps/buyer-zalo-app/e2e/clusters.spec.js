import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// The cluster picker (E02-T01) in the emulated Zalo host, with /api answered by the provisional mock, on the
// real zmp-sdk build. Nearest first from a Zalo location token (E02-T15) is in clusters-nearby.spec.js.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await serveMiniApp(page, testInfo.offOrigin);
  await serveMockApi(page, testInfo.api);
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  const expected = testInfo.expectedConsoleErrors ?? [];
  expect(testInfo.consoleErrors.filter((text) => !expected.some((pattern) => pattern.test(text)))).toEqual([]);
  expect(testInfo.api.filter((call) => call.apiKey !== 'pk_e2e_placeholder')).toEqual([]);
});

const clusterNames = (page) => page.getByRole('list', { name: 'Danh sách chợ' }).locator('.cluster-option__name').allTextContents();

test('picker by name; the choice survives a restart through the storage fallback, and can be changed', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/`);
  await expect(page.getByRole('heading', { level: 1, name: 'Chọn chợ của bạn' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`/zapps/${APP_ID}/clusters`);
  await expect.poll(() => clusterNames(page)).toEqual(['Cityland Park Hills', 'Ehome 3', 'Ehome 5', 'Sunview Town']);
  await expect(page.getByRole('button', { name: 'Dùng vị trí của tôi' })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('picker.png'), fullPage: true });

  await page.getByRole('button', { name: /^Sunview Town/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sunview Town' })).toBeVisible();
  // A restart: a new page load of the Mini App.
  await page.goto(`${BASE}/`);
  await expect(page.getByRole('heading', { level: 1, name: 'Sunview Town' })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('home.png'), fullPage: true });

  await page.getByRole('link', { name: 'Đổi chợ' }).click();
  await expect(page.getByRole('button', { name: /^Sunview Town/ })).toHaveAttribute('aria-current', 'true');
  expect(new URL(page.url()).pathname).toBe(`/zapps/${APP_ID}/clusters`);
});

test('a stored cluster the backend no longer returns is cleared, with a notice', async ({ page }, testInfo) => {
  // Chrome logs the deliberate 404 response itself; that line, and only that, is expected.
  testInfo.expectedConsoleErrors = [/^Failed to load resource: the server responded with a status of 404 \(Not Found\)$/];
  await page.goto(`${BASE}/clusters`);
  await page.getByRole('button', { name: /^Ehome 5/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ehome 5' })).toBeVisible();
  await page.route(/\/api\/local-market\/clusters\/cl_mock_ehome5$/, (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ data: null, meta: null, errors: [{ code: 'NOT_FOUND', message: 'x' }] }) }),
  );
  await page.goto(`${BASE}/`);
  await expect(page.getByText('Chợ Ehome 5 không còn hoạt động. Vui lòng chọn chợ khác.')).toBeVisible();
});

test('with the real zmp-sdk outside the Zalo app, a tap ends with the list by name and sends nothing', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/clusters`);
  await page.getByRole('button', { name: 'Dùng vị trí của tôi' }).click();
  await expect(page.getByText('Chưa lấy được vị trí lúc này. Danh sách được xếp theo tên.')).toBeVisible({ timeout: 10000 });
  await expect.poll(() => clusterNames(page)).toEqual(['Cityland Park Hills', 'Ehome 3', 'Ehome 5', 'Sunview Town']);
  expect(testInfo.api.filter((call) => call.path.endsWith('/nearby'))).toEqual([]);
});
