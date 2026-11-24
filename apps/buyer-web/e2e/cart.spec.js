import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';

// Cart (E02-T04, ADR-005) on the production build. /api is the mock: built cart routes, the provisional R10
// read and R11 variants. The browser and the mock both run at 10:15, when the morning and lunch stalls are open.
const MORNING = new Date('2026-11-23T10:15:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const NBSP = ' ';

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(MORNING);
  await page.addInitScript((cluster) => {
    if (!localStorage.getItem('mnd-market.cluster')) localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 }));
  }, EHOME3);
  await serveMockApi(page, testInfo.api, { now: () => MORNING });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.consoleErrors).toEqual([]);
});

test('add, switch stalls through the dialog, keep the guest cart across a reload, and change it on the cart page', async ({ page }, testInfo) => {
  await page.goto('/stalls/stl_mock_morning');
  await page.getByRole('button', { name: 'Thêm Xôi gà xé vào giỏ' }).click();
  await expect(page.getByRole('link', { name: 'Giỏ hàng 1 món' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Chọn loại Cà phê sữa đá' }).selectOption({ label: `Ly lớn · 25.000${NBSP}₫` });
  await page.getByRole('button', { name: 'Thêm Cà phê sữa đá vào giỏ' }).click();
  await expect(page.getByRole('link', { name: 'Giỏ hàng 2 món' })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);

  // Another stall: Keep changes nothing (ADR-001 D6).
  await page.goto('/stalls/stl_mock_lunch');
  await page.getByRole('button', { name: 'Thêm Phở bò tái vào giỏ' }).click();
  const dialog = page.getByRole('dialog', { name: 'Giỏ hàng đang có món của Bếp Cô Ba' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Giữ giỏ hàng hiện tại' })).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('stall-switch.png') });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('link', { name: 'Giỏ hàng 2 món' })).toBeVisible();

  // The guest cart (ID and token) survives a reload: the cart page reads it from the backend.
  await page.goto('/cart');
  await expect(page.getByRole('list', { name: 'Món trong giỏ' }).getByRole('listitem')).toHaveCount(2);
  await page.reload();
  await expect(page.getByRole('list', { name: 'Món trong giỏ' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.locator('.cart-totals__row--total dd')).toHaveText(`55.000${NBSP}₫`);
  await page.getByRole('button', { name: 'Tăng số lượng Xôi gà xé' }).click();
  await expect(page.locator('.cart-totals__row--total dd')).toHaveText(`85.000${NBSP}₫`);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('cart.png'), fullPage: true });

  // Storage holds the cluster and the cart pointer with its guest token (ADR-005 D2), nothing else; the
  // token travels in a header only, never in a request path.
  const stored = await page.evaluate(() => ({ ...localStorage }));
  expect(Object.keys(stored).sort()).toEqual(['mnd-market.cart', 'mnd-market.cluster']);
  const { state } = JSON.parse(stored['mnd-market.cart']);
  const token = state.cartsByStall.stl_mock_morning.guestToken;
  expect(token).toMatch(/^tok_mock_/);
  expect(testInfo.api.some((c) => c.path.includes(token))).toBe(false);

  // Start a new cart: the old one is forgotten, token included.
  await page.goto('/stalls/stl_mock_lunch');
  await page.getByRole('button', { name: 'Thêm Phở bò tái vào giỏ' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Tạo giỏ hàng mới' }).click();
  await expect(page.getByRole('link', { name: 'Giỏ hàng 1 món' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('mnd-market.cart'))).not.toContain(token);
});
