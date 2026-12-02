import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// The Mini App picker nearest first from a Zalo location token (E02-T15; backend ADR-054), on the build with
// the zmp-sdk stand-in, against the provisional `POST /local-market/clusters/nearby` mock (backend E02-T28 and
// E19-T12 not built).
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const BY_NAME = ['Cityland Park Hills', 'Ehome 3', 'Ehome 5', 'Sunview Town'];

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await serveMiniApp(page, testInfo.offOrigin, BUILDS.zaloStandIn.www);
  await serveMockApi(page, testInfo.api);
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  const expected = testInfo.expectedConsoleErrors ?? [];
  expect(testInfo.consoleErrors.filter((text) => !expected.some((pattern) => pattern.test(text)))).toEqual([]);
  expect(testInfo.api.filter((call) => call.apiKey !== 'pk_e2e_placeholder')).toEqual([]);
  // ADR-054 D1: the tokens never go in a URL.
  expect(testInfo.api.filter((call) => /zloc_|zat_/.test(call.path))).toEqual([]);
});

const clusterNames = (page) => page.getByRole('list', { name: 'Danh sách chợ' }).locator('.cluster-option__name').allTextContents();
const standIn = (page) => page.evaluate(() => ({ ...window.__zaloStandIn }));
const nearbyCalls = (testInfo) => testInfo.api.filter((call) => call.path === '/api/local-market/clusters/nearby');

test('nearest first after the tap, then all clusters by name again; nothing stored', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    window.__zaloStandIn = { accessToken: 'zat_lan', locationToken: 'zloc_mock_ehome3' };
  });
  await page.goto(`${BASE}/clusters`);
  await expect.poll(() => clusterNames(page)).toEqual(BY_NAME);
  await expect(page.getByText('Chia sẻ vị trí để xem các chợ gần bạn trước.', { exact: false })).toBeVisible();
  expect((await standIn(page)).locationCalls ?? 0).toBe(0);
  expect(nearbyCalls(testInfo)).toEqual([]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('before-tap.png'), fullPage: true });

  await page.getByRole('button', { name: 'Dùng vị trí của tôi' }).click();
  await expect.poll(() => clusterNames(page)).toEqual(['Ehome 3']);
  await expect(page.getByText('Các chợ phục vụ vị trí của bạn, gần nhất trước.')).toBeVisible();
  await expect.poll(() => nearbyCalls(testInfo)).toEqual([{ method: 'POST', path: '/api/local-market/clusters/nearby', apiKey: 'pk_e2e_placeholder' }]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('nearby.png'), fullPage: true });
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toMatch(/zloc_|zat_/);

  await page.getByRole('button', { name: 'Xem tất cả chợ' }).click();
  await expect.poll(() => clusterNames(page)).toEqual(BY_NAME);

  await page.getByRole('button', { name: 'Dùng vị trí của tôi' }).click();
  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ehome 3' })).toBeVisible();
});

test('a refused token keeps the list by name, and a retry asks Zalo again', async ({ page }, testInfo) => {
  // Chrome logs the deliberate 422 response itself; that line, and only that, is expected.
  testInfo.expectedConsoleErrors = [/^Failed to load resource: the server responded with a status of 422 \(Unprocessable Entity\)$/];
  await page.addInitScript(() => {
    window.__zaloStandIn = { accessToken: 'zat_lan', locationToken: 'zloc_mock_expired' };
  });
  await page.goto(`${BASE}/clusters`);
  await page.getByRole('button', { name: 'Dùng vị trí của tôi' }).click();
  await expect(page.getByText('Chưa lấy được vị trí lúc này. Danh sách được xếp theo tên.')).toBeVisible();
  await expect.poll(() => clusterNames(page)).toEqual(BY_NAME);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('unavailable.png'), fullPage: true });

  await page.evaluate(() => {
    window.__zaloStandIn.locationToken = 'zloc_mock_ehome3';
  });
  await page.getByRole('button', { name: 'Thử lấy vị trí lại' }).click();
  await expect.poll(() => clusterNames(page)).toEqual(['Ehome 3']);
  expect((await standIn(page)).locationCalls).toBe(2);
});

test('a declined prompt keeps the list by name and sends nothing', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    window.__zaloStandIn = { accessToken: 'zat_lan', locationToken: null };
  });
  await page.goto(`${BASE}/clusters`);
  await page.getByRole('button', { name: 'Dùng vị trí của tôi' }).click();
  await expect(page.getByText('Bạn chưa cho phép dùng vị trí. Danh sách được xếp theo tên.')).toBeVisible();
  await expect.poll(() => clusterNames(page)).toEqual(BY_NAME);
  await expect(page.locator('.location-panel button')).toHaveCount(0);
  expect(nearbyCalls(testInfo)).toEqual([]);
});
