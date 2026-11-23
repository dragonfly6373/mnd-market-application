import { createRequire } from 'node:module';

const AXE_PATH = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

/** WCAG 2.1 A/AA in a real browser, colour contrast included. */
export async function axeViolations(page) {
  await page.addScriptTag({ path: AXE_PATH });
  return page.evaluate(async () => {
    const { violations } = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} (${v.help})`));
  });
}

/** How far the page is wider than the viewport; 0 or less means no horizontal scroll. */
export const horizontalOverflow = (page) =>
  page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);

/** Keys that shared-logic persisted in localStorage. */
export const storedKeys = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mnd-market.')));

/**
 * Answers the app's same-origin `/api/*` requests from the provisional backend mock (Storefront SAD §9),
 * since the cluster routes are not built yet. Records each request's method, path with query, and
 * X-API-Key in `log`.
 */
export async function serveMockApi(page, log = [], { clusters, now } = {}) {
  const { createStorefrontMockFetch } = await import('@mnd-market/shared-logic/mocks');
  // `now` is the mock server's clock; pass the page's fixed time, since the mock runs outside the page.
  const mockFetch = createStorefrontMockFetch({ clusters, now });
  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    log.push({ method: request.method(), path: `${url.pathname}${url.search}`, apiKey: request.headers()['x-api-key'] ?? null });
    const response = await mockFetch(`${url.pathname}${url.search}`, { method: request.method(), headers: request.headers(), body: request.postData() ?? undefined });
    await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() });
  });
}
