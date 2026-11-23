import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, storedKeys } from './checks.js';

// Builds without a usable storefront key (playwright.config.js): the app shows only the configuration
// error, makes no API request, stores nothing, and never prints the configured value (ADR-003 D2).
test.beforeEach(async ({ page }, testInfo) => {
  testInfo.requests = [];
  testInfo.consoleErrors = [];
  page.on('request', (request) => testInfo.requests.push(request.url()));
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
});

test.afterEach(async ({ baseURL }, testInfo) => {
  const origin = new URL(baseURL).origin;
  expect(testInfo.requests.filter((url) => new URL(url).origin !== origin)).toEqual([]);
  expect(testInfo.requests.filter((url) => new URL(url).pathname.startsWith('/api'))).toEqual([]);
  expect(testInfo.consoleErrors).toEqual([]);
});

for (const path of ['/', '/gian-hang/bat-ky']) {
  test(`${path} shows only the configuration error, at 360 px, and passes axe`, async ({ page }, testInfo) => {
    const { problem, key } = testInfo.project.metadata;
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: 'Ứng dụng chưa được cấu hình đúng' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText(`Mã lỗi: ${problem}`);
    // No shell: no header, navigation, or link to anywhere else.
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByRole('link')).toHaveCount(0);
    if (key) expect(await page.locator('body').innerText()).not.toContain(key);
    expect(await storedKeys(page)).toEqual([]);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(await axeViolations(page)).toEqual([]);
    if (path === '/') await page.screenshot({ path: testInfo.outputPath(`${problem}.png`), fullPage: true });
  });
}
