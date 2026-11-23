import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

const AXE_PATH = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const BASE = `${ORIGIN}/zapps/${APP_ID}`;

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await serveMiniApp(page, testInfo.offOrigin);
});

// Playwright requires an object pattern as the first parameter, even when no fixture is used.
// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  expect(testInfo.consoleErrors).toEqual([]);
});

async function axeViolations(page) {
  await page.addScriptTag({ path: AXE_PATH });
  return page.evaluate(async () => {
    const { violations } = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} (${v.help})`));
  });
}

const horizontalOverflow = (page) =>
  page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);

for (const [path, heading, shot] of [
  ['/', 'Chợ gần bạn', 'home'],
  ['/khong-co', 'Không tìm thấy trang', 'not-found'],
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
  await page.goto(`${BASE}/khong-co`);
  await page.getByRole('link', { name: 'Về trang chủ' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Chợ gần bạn' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`/zapps/${APP_ID}`);
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await expect(nav.getByRole('link', { name: 'Trang chủ' })).toHaveAttribute('aria-current', 'page');
  const box = await nav.boundingBox();
  expect(Math.round(box.y + box.height)).toBe(page.viewportSize().height);
  expect(await page.evaluate(async () => (await document.fonts.ready, document.fonts.check('20px "Material Design Icons"')))).toBe(true);
});

test('starts cleanly in zmp-sdk web mode: no errors, and nothing stored before a selection', async ({ page }) => {
  await page.goto(`${BASE}/`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // initSharedLogic rehydrated without errors (afterEach checks the console); nothing is written until a selection.
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mnd-market.')))).toEqual([]);
});
