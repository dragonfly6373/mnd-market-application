import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, storedKeys } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Mini App builds without a usable storefront key (e2e/builds.js): the app shows only the configuration
// error, makes no API request, stores nothing, and never prints the configured value (ADR-003 D2).
const BASE = `${ORIGIN}/zapps/${APP_ID}`;

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.requests = [];
  testInfo.consoleErrors = [];
  page.on('request', (request) => testInfo.requests.push(new URL(request.url()).pathname));
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await serveMiniApp(page, testInfo.offOrigin, testInfo.project.metadata.www);
});

// Playwright requires an object pattern as the first parameter, even when no fixture is used.
// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  expect(testInfo.requests.filter((path) => path.startsWith('/api'))).toEqual([]);
  expect(testInfo.consoleErrors).toEqual([]);
});

for (const path of ['/', '/gian-hang/bat-ky']) {
  test(`${path} shows only the configuration error under /zapps/<APP_ID>, at 360 px, and passes axe`, async ({ page }, testInfo) => {
    const { problem, key } = testInfo.project.metadata;
    await page.goto(`${BASE}${path}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Ứng dụng chưa được cấu hình đúng' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText(`Mã lỗi: ${problem}`);
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByRole('link')).toHaveCount(0);
    if (key) expect(await page.locator('body').innerText()).not.toContain(key);
    expect(await storedKeys(page)).toEqual([]);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(await axeViolations(page)).toEqual([]);
    if (path === '/') await page.screenshot({ path: testInfo.outputPath(`${problem}.png`), fullPage: true });
  });
}
