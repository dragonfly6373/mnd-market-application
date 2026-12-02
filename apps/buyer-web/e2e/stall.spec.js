import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';

// Stall detail (E02-T03) against the production build, /api answered by the provisional mock (E19-T04,
// R8), with the browser and the mock server both at 12:30 market time.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.photos = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await page.addInitScript((cluster) => localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 })), EHOME3);
  await serveMockApi(page, testInfo.api, { now: () => LUNCH, photoLog: testInfo.photos });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.consoleErrors).toEqual([]);
  expect(testInfo.api.filter((call) => call.apiKey !== 'pk_e2e_placeholder')).toEqual([]);
});

const titles = (page) => page.getByRole('list', { name: 'Món ăn' }).getByRole('heading', { level: 3 }).allTextContents();

test('from a listing to the stall page: profile and menu, without sideways scroll', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Cơm Nhà Lan' }).first().click();
  await expect(page).toHaveURL(/\/stalls\/stl_mock_lunch$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeVisible();
  await expect(page.getByText('Hôm nay mở cửa 10:00 – 14:00')).toBeVisible();
  // ADR-008 D1 (E02-T16): self-delivery inside the stall's cluster.
  await expect(page.getByRole('list', { name: 'Cách nhận món' }).getByRole('listitem')).toHaveText(['Giao trong Ehome 3']);
  // ADR-008 D2 (E02-T17): the stall's delivery note; this stall has no seating.
  await expect(page.locator('.stall-header__note')).toHaveText('Ghi chú giao hàng: Giao đến sảnh block, nhận đơn từ 2 phần.');
  await expect(page.getByText(/Có chỗ ngồi tại quầy/)).toHaveCount(0);
  // Five dishes and the bookable court (E05-T02, ADR-019; listed on this stall's own page only).
  await expect.poll(() => titles(page)).toHaveLength(6);
  await expect(page).toHaveTitle('Cơm Nhà Lan · MND Market');
  const stallListings = () => testInfo.api.filter((c) => c.path.includes('stallId=')).map((c) => new URL(c.path, 'http://x').searchParams);
  await expect.poll(() => stallListings().map((p) => [p.get('stallId'), p.get('at')])).toEqual([['stl_mock_lunch', '12:30']]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('stall-open.png'), fullPage: true });

  // Back returns to home.
  await page.goBack();
  await expect(page.getByRole('heading', { level: 2, name: 'Bữa trưa' })).toBeVisible();
});

test('a closed stall shows its hours and menu; an unknown stall is not found', async ({ page }, testInfo) => {
  await page.goto('/stalls/stl_mock_morning');
  await expect(page.getByText('Gian hàng chưa mở bán lúc này. Bạn có thể đặt món trong giờ mở cửa 05:30 – 10:30.')).toBeVisible();
  // ADR-008 D2 (E02-T17): seating with a count, and the note under the modes.
  await expect(page.getByText('Có chỗ ngồi tại quầy · 12 chỗ')).toBeVisible();
  await expect(page.locator('.stall-header__note')).toHaveText('Ghi chú giao hàng: Giao tận cửa căn hộ trong 20 phút.');
  await expect.poll(() => titles(page)).toHaveLength(5);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('stall-closed.png'), fullPage: true });

  await page.goto('/stalls/stl_missing');
  await expect(page.getByRole('heading', { level: 1, name: 'Không tìm thấy gian hàng' })).toBeVisible();
  // The 404 is the expected answer here, not a page error.
  testInfo.consoleErrors = testInfo.consoleErrors.filter((e) => !/404/.test(e));
});

// E02-T17: the note is stall-authored. The longest one the backend allows (160 characters, ADR-062 D2),
// even without a space, wraps inside the header and never scrolls the page sideways.
test('the longest delivery note wraps without sideways scroll', async ({ page }) => {
  const { MOCK_STALLS, toMockStallProfile } = await import('@mnd-market/shared-logic/mocks');
  const lunch = MOCK_STALLS.find((s) => s.id === 'stl_mock_lunch');
  const deliveryNote = 'Giaođếnsảnhblock'.repeat(10);
  expect([...deliveryNote]).toHaveLength(160);
  await page.route(/\/api\/local-market\/stalls\/stl_mock_lunch$/, (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { ...toMockStallProfile(lunch, '12:30'), deliveryNote }, meta: null, errors: [] }) }),
  );
  await page.goto('/stalls/stl_mock_lunch');
  await expect(page.locator('.stall-header__note')).toContainText(deliveryNote);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});

// E02-T18 (ADR-008 D3, D4): the stall's approved photos under the header, from the backend's public photo
// host (backend ADR-064), with no key or bearer; a full-screen viewer in a native <dialog>.
const photosLoaded = (page, selector) =>
  page.locator(selector).evaluateAll((images) => images.length > 0 && images.every((img) => img.complete && img.naturalWidth > 0));

test('stall photos: a gallery that scrolls inside itself, and a viewer with keyboard and focus handling', async ({ page }, testInfo) => {
  const photoLog = testInfo.photos;
  await page.goto('/stalls/stl_mock_morning');
  const gallery = page.getByRole('region', { name: 'Ảnh gian hàng' });
  const thumbnails = gallery.getByRole('button');
  await expect(thumbnails).toHaveText(['', '', '']);
  await expect(thumbnails.nth(1)).toHaveAccessibleName('Xem ảnh lớn: Ảnh gian hàng Bếp Cô Ba 2');
  await expect.poll(() => photosLoaded(page, '.stall-photos__image')).toBe(true);
  expect(photoLog.length).toBeGreaterThan(0);
  expect(photoLog.filter((call) => call.apiKey || call.authorization)).toEqual([]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('stall-photos.png') });

  await thumbnails.nth(1).click();
  const viewer = page.getByRole('dialog', { name: 'Ảnh gian hàng Bếp Cô Ba' });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByText('Ảnh 2 / 3')).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Đóng' })).toBeFocused();
  await expect.poll(() => photosLoaded(page, '.photo-viewer__image')).toBe(true);
  // The image fits the screen, and the page behind does not scroll.
  const fits = await page.evaluate(() => {
    const box = document.querySelector('.photo-viewer__image').getBoundingClientRect();
    return box.width > 0 && box.right <= innerWidth && box.bottom <= innerHeight;
  });
  expect(fits).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('stall-photo-viewer.png') });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
  expect(await axeViolations(page)).toEqual([]);

  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByText('Ảnh 3 / 3')).toBeVisible();
  await expect(viewer.getByText('Bàn ghế trước kiot')).toBeVisible();
  await viewer.getByRole('button', { name: 'Ảnh sau' }).click();
  await expect(viewer.getByText('Ảnh 1 / 3')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(thumbnails.nth(0)).toBeFocused();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');
});

test('stall photos take their space before they load, and a stall without photos has no gallery', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route('https://media.mock.mnd-market.test/**', async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto('/stalls/stl_mock_morning');
  const menu = page.getByRole('heading', { level: 2, name: 'Thực đơn' });
  await expect(menu).toBeVisible();
  const before = await menu.boundingBox();
  const thumbnailBoxes = () => page.locator('.stall-photos__button').evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().toJSON()));
  const rowBefore = await page.locator('.stall-photos__list').boundingBox();
  const thumbnailsBefore = await thumbnailBoxes();
  expect(thumbnailsBefore.every((box) => box.width > 0 && box.height > 0)).toBe(true);
  release();
  await expect.poll(() => photosLoaded(page, '.stall-photos__image')).toBe(true);
  expect(await menu.boundingBox()).toEqual(before);
  expect(await page.locator('.stall-photos__list').boundingBox()).toEqual(rowBefore);
  expect(await thumbnailBoxes()).toEqual(thumbnailsBefore);

  await page.goto('/stalls/stl_mock_evening');
  await expect(page.getByRole('heading', { level: 1, name: 'Ăn Vặt Bé Na' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ảnh gian hàng' })).toHaveCount(0);
});

test('contact via Zalo: a hint for an opted-in stall, with no button, link, or ID, at 360 px (E02-T11)', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/stalls/stl_mock_evening');
  await expect(page.getByText('Liên hệ gian hàng qua Zalo trong ứng dụng MND Market trên Zalo')).toBeVisible();
  await expect(page.getByRole('button', { name: /zalo/i })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /zalo/i })).toHaveCount(0);
  expect(await page.content()).not.toContain('zl_mock_');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('stall-zalo-hint-360.png'), fullPage: true });

  await page.goto('/stalls/stl_mock_lunch');
  await expect(page.getByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeVisible();
  await expect(page.getByText(/Liên hệ gian hàng qua Zalo/)).toHaveCount(0);
});

// E03-T02 (ADR-015 D3): the stall's seller rating from the built store summary, one spoken label.
test('stall rating: the lunch stall shows its average and count; a stall nobody rated says so', async ({ page }, testInfo) => {
  await page.goto('/stalls/stl_mock_lunch');
  await expect(page.getByRole('img', { name: '4,5 trên 5, 37 đánh giá' })).toBeVisible();
  await expect.poll(() => testInfo.api.filter((c) => c.path.includes('rating-summary')).map((c) => c.path)).toEqual(['/api/stores/st_mock_lunch/rating-summary']);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.goto('/stalls/stl_mock_morning');
  await expect(page.getByRole('img', { name: 'Chưa có đánh giá' })).toBeVisible();
});
