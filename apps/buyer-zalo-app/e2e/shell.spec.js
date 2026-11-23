import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi, storedKeys } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

const BASE = `${ORIGIN}/zapps/${APP_ID}`;

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await serveMiniApp(page, testInfo.offOrigin);
  await serveMockApi(page);
});

// Playwright requires an object pattern as the first parameter, even when no fixture is used.
// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  expect(testInfo.consoleErrors).toEqual([]);
});

for (const [path, heading, shot] of [
  ['/', 'Chọn chợ của bạn', 'picker'],
  ['/does-not-exist', 'Không tìm thấy trang', 'not-found'],
]) {
  test(`${path} loads from app-config.json under /zapps/<APP_ID>, without horizontal scroll, and passes axe`, async ({ page }, testInfo) => {
    await page.goto(`${BASE}${path}`);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(await axeViolations(page)).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(`${shot}.png`), fullPage: true });
  });
}

test('navigates inside the basename and loads the self-hosted MDI font', async ({ page }) => {
  await page.goto(`${BASE}/does-not-exist`);
  await page.getByRole('link', { name: 'Về trang chủ' }).click();
  // No cluster yet, so home opens the picker, still inside the basename.
  await expect(page.getByRole('heading', { level: 1, name: 'Chọn chợ của bạn' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`/zapps/${APP_ID}/clusters`);
  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ehome 3' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`/zapps/${APP_ID}`);
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await expect(nav.getByRole('link', { name: 'Trang chủ' })).toHaveAttribute('aria-current', 'page');
  const box = await nav.boundingBox();
  expect(Math.round(box.y + box.height)).toBe(page.viewportSize().height);
  expect(await page.evaluate(async () => (await document.fonts.ready, document.fonts.check('20px "Material Design Icons"')))).toBe(true);
});

test('starts cleanly in zmp-sdk web mode: no errors, and nothing stored before a selection', async ({ page }) => {
  await page.goto(`${BASE}/`);
  await expect(page.getByRole('list', { name: 'Danh sách chợ' })).toBeVisible();
  // initSharedLogic rehydrated without errors (afterEach checks the console); nothing is written until a selection.
  expect(await storedKeys(page)).toEqual([]);
});
