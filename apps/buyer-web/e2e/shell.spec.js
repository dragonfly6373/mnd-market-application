import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';

// Records every request's origin and every console error, so each test can assert there are none
// from elsewhere (ADR-001 D12: self-hosted only).
test.beforeEach(async ({ page }, testInfo) => {
  testInfo.requests = [];
  testInfo.consoleErrors = [];
  page.on('request', (request) => testInfo.requests.push(request.url()));
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await serveMockApi(page);
});

test.afterEach(async ({ baseURL }, testInfo) => {
  const origin = new URL(baseURL).origin;
  expect(testInfo.requests.filter((url) => new URL(url).origin !== origin)).toEqual([]);
  expect(testInfo.consoleErrors).toEqual([]);
});

for (const [path, heading] of [
  ['/', 'Chọn chợ của bạn'],
  ['/does-not-exist', 'Không tìm thấy trang'],
]) {
  test(`${path} renders the shell without horizontal scroll and passes axe`, async ({ page }, testInfo) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(await axeViolations(page)).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(`${path === '/' ? 'picker' : 'not-found'}.png`), fullPage: true });
  });
}

test('loads the self-hosted MDI font and shows icons', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const font = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('20px "Material Design Icons"');
  });
  expect(font).toBe(true);
  expect(testInfo.requests.some((url) => /\/assets\/materialdesignicons-webfont-[\w-]+\.woff2$/.test(url))).toBe(true);
  const iconWidth = await page.locator('.app-brand .mdi').evaluate((el) => el.getBoundingClientRect().width);
  expect(iconWidth).toBeGreaterThan(0);
});

test('puts the navigation at the bottom on a phone and in the header on a desktop', async ({ page }, testInfo) => {
  // Home needs a cluster (E02-T01); choose one so the home item is the current page.
  await page.goto('/clusters');
  await page.getByRole('button', { name: /^Ehome 3/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ehome 3' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await expect(nav.getByRole('link', { name: 'Trang chủ' })).toHaveAttribute('aria-current', 'page');
  const box = await nav.boundingBox();
  const viewport = page.viewportSize();
  const header = await page.getByRole('banner').boundingBox();
  if (testInfo.project.name === 'phone-360') {
    expect(Math.round(box.y + box.height)).toBe(viewport.height);
    expect(box.width).toBe(viewport.width);
    // Touch target: every nav link is at least 44 px high.
    for (const link of await nav.getByRole('link').all()) expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
  } else {
    expect(box.y + box.height).toBeLessThanOrEqual(header.y + header.height);
  }
});

test('the first Tab reaches the skip link, which moves to the main content', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Bỏ qua đến nội dung chính' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});
