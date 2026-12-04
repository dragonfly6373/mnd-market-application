import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';

// First paint from index.html alone (ADR-010). The shell is seen by itself by answering the entry script
// with an empty module: nothing runs, so only the inline shell CSS applies, as before any script or external
// stylesheet arrives. Its header and navigation must sit where the mounted app's do (D4), on the home route,
// at 360 px and on desktop.

const ENTRY_SCRIPT = /\/assets\/index-[\w-]+\.js$/;

const frameBoxes = (page) =>
  page.evaluate(() =>
    Object.fromEntries(
      ['.app-header', '.app-nav'].map((selector) => {
        const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
        return [selector, { x, y, width, height }];
      }),
    ),
  );

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await serveMockApi(page);
});

test.afterEach(async ({ page }, testInfo) => {
  page.removeAllListeners('console');
  expect(testInfo.consoleErrors).toEqual([]);
});

test('paints the shell from the HTML alone, without the main stylesheet', async ({ page }, testInfo) => {
  await page.route(ENTRY_SCRIPT, (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.goto('/');
  await expect(page.getByText('MND Market')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Đang tải…');
  // The main stylesheet does not apply until the app switches it on.
  await expect(page.locator('link[data-app-styles]')).toHaveAttribute('media', 'print');
  const surface = await page.locator('.app-header').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(surface).toBe('rgb(255, 255, 255)');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  // Nothing in the shell is focusable, and the placeholder navigation is hidden from assistive technology.
  expect(await page.locator('#root a, #root button, #root [tabindex]').count()).toBe(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('shell.png'), fullPage: true });
});

// Two starts on the home route: a first visit (no cluster yet, so home opens the picker and no navigation
// item is current) and a returning buyer (a chosen cluster, so home renders and "Trang chủ" is current).
// For the returning buyer the category row keeps its height while the categories load (E02-T20), so home's
// own content does not move either.
const STARTS = [
  { name: 'a first visit', heading: 'Chọn chợ của bạn', prepare: async () => {} },
  {
    name: 'a returning buyer',
    heading: 'Ehome 3',
    prepare: async (page) => {
      await page.goto('/clusters');
      await page.getByRole('button', { name: /^Ehome 3/ }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Ehome 3' })).toBeVisible();
    },
  },
];

for (const start of STARTS) {
  test(`the shell header and navigation sit where the mounted ones do, on ${start.name}`, async ({ page }) => {
    await start.prepare(page);
    await page.route(ENTRY_SCRIPT, (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.goto('/');
    await expect(page.getByRole('status')).toHaveText('Đang tải…');
    const shell = await frameBoxes(page);

    await page.unroute(ENTRY_SCRIPT);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: start.heading })).toBeVisible();
    await expect(page.locator('link[data-app-styles]')).toHaveAttribute('media', 'all');
    await page.evaluate(() => document.fonts.ready);
    const mounted = await frameBoxes(page);

    for (const selector of Object.keys(shell)) {
      for (const side of ['x', 'y', 'width', 'height']) {
        const message = `${selector} ${side}: shell ${shell[selector][side]}, mounted ${mounted[selector][side]}`;
        expect(Math.abs(shell[selector][side] - mounted[selector][side]), message).toBeLessThanOrEqual(1);
      }
    }
  });

  test(`mounting the app over the shell shifts no layout (CLS 0), on ${start.name}`, async ({ page }) => {
    await start.prepare(page);
    await page.addInitScript(() => {
      // A shift is the frame's when one of its sources is the header, the navigation, the main area itself,
      // or inside the header or navigation.
      const inFrame = (node) => {
        const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
        return Boolean(element && (element.closest('.app-header, .app-nav') || element.matches('.app-main')));
      };
      window.__layoutShifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.hadRecentInput) continue;
          const rect = (r) => `${r.x},${r.y} ${r.width}x${r.height}`;
          window.__layoutShifts.push({
            value: entry.value,
            frame: entry.sources.some((source) => inFrame(source.node)),
            // The culprit, for the host gate's failure message.
            sources: entry.sources.map((source) => {
              const el = source.node?.nodeType === Node.ELEMENT_NODE ? source.node : source.node?.parentElement;
              return `${el?.tagName?.toLowerCase() ?? '?'}.${el?.className ?? ''} [${rect(source.previousRect)}] -> [${rect(source.currentRect)}]`;
            }),
          });
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: start.heading })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    // Let any late shift (icon font, listings) be reported.
    await page.waitForTimeout(500);
    const shifts = await page.evaluate(() => window.__layoutShifts);
    const total = (list) => list.reduce((sum, shift) => sum + shift.value, 0);
    expect(total(shifts.filter((shift) => shift.frame)), 'the header, navigation and main frame').toBe(0);
    // Tolerance confirmed by user decision 2026-12-04 (ADR-033): content inside .app-main may shift by sub-pixel rounding (a
    // late text or image box settling on a fractional pixel; seen on the host as 2.3e-6). The tolerance is
    // 0.001, a hundredth of the CLS "good" threshold (0.1); anything larger fails and names its sources.
    const SUBPIXEL_TOLERANCE = 0.001;
    const culprits = shifts.filter((shift) => shift.value > 0).map((shift) => `${shift.value}: ${shift.sources.join(' | ')}`);
    expect(total(shifts), `layout shifts: ${culprits.join('; ')}`).toBeLessThanOrEqual(SUBPIXEL_TOLERANCE);
  });
}
