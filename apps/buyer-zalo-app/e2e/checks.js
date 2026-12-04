import { readFileSync } from 'node:fs';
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

const PHOTO_FIXTURES = { landscape: readFileSync(new URL('./fixtures/stall-photo-landscape.jpg', import.meta.url)), portrait: readFileSync(new URL('./fixtures/stall-photo-portrait.jpg', import.meta.url)) };

/**
 * The mock's photo host (backend ADR-064: public renditions, no key): a fixture JPEG of the photo's
 * orientation, with the backend's headers. Each request goes to `log` (serveMockApi's `photoLog`, kept apart
 * from the API log) with whatever key or bearer it carried, which must be none.
 */
async function servePhotos(page, log, origin, photosByStall) {
  const photos = Object.values(photosByStall).flat();
  await page.route(`${origin}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    log.push({ path: url.pathname, apiKey: request.headers()['x-api-key'] ?? null, authorization: request.headers().authorization ?? null });
    const photo = photos.find((p) => p.id === url.pathname.split('/')[3]);
    if (!photo) return route.fulfill({ status: 404, headers: { 'Cache-Control': 'no-store' }, body: '' });
    return route.fulfill({
      status: 200,
      contentType: 'image/jpeg',
      headers: { 'Cache-Control': 'public, max-age=86400', 'Cross-Origin-Resource-Policy': 'cross-origin', 'X-Content-Type-Options': 'nosniff' },
      body: PHOTO_FIXTURES[photo.height > photo.width ? 'portrait' : 'landscape'],
    });
  });
}

/**
 * Answers the app's `/api/*` requests from the backend mock (Storefront SAD §9): the built routes in their
 * documented shape, and the provisional ones, so no backend runs in these checks. Records each request's method, path with query, and
 * X-API-Key in `log`. Also serves the mock's photo host; those requests go to `photoLog`.
 */
export async function serveMockApi(page, log = [], { clusters, now, photoLog = [], search, searchCategoryIndex, searchRegionLinked } = {}) {
  const { createStorefrontMockFetch, MOCK_PHOTO_ORIGIN, MOCK_STALL_PHOTOS } = await import('@mnd-market/shared-logic/mocks');
  await servePhotos(page, photoLog, MOCK_PHOTO_ORIGIN, MOCK_STALL_PHOTOS);
  // `now` is the mock server's clock; pass the page's fixed time, since the mock runs outside the page.
  const mockFetch = createStorefrontMockFetch({ clusters, now, search, searchCategoryIndex, searchRegionLinked });
  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    log.push({ method: request.method(), path: `${url.pathname}${url.search}`, apiKey: request.headers()['x-api-key'] ?? null });
    const response = await mockFetch(`${url.pathname}${url.search}`, { method: request.method(), headers: request.headers(), body: request.postData() ?? undefined });
    await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() });
  });
}
