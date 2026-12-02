import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// The slot picker (E05-T02, ADR-017 D2–D4, D12; ADR-019) on the PROVISIONAL mock of the R35 lookup: "Chọn giờ" on the bookable variant
// only, the cluster's availability, radios by role, sign-in first, and the hold (the cart add-line with the slotId). Navigation stays
// inside the app after sign-in (a reload drops the in-memory session). The request log is polled after each UI change.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const OPEN = { name: 'Chọn giờ Sân cầu lông' };
const availabilityCalls = (testInfo) => testInfo.api.filter((c) => c.path.includes('/booking/resources/res_mock_court/availability')).map((c) => new URL(c.path, 'http://x').searchParams);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  // A signed-in buyer with no active cart yet gets 404 from `GET /carts/current` (built contract, Cart SAD): the only intentional 404.
  const noCartYet = (message) => / 404 /.test(message.text()) && /\/api\/carts\/current\?/.test(message.location().url);
  page.on('console', (message) => message.type() === 'error' && !noCartYet(message) && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await page.addInitScript((cluster) => {
    if (!localStorage.getItem('mnd-market.cluster')) localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 }));
  }, EHOME3);
  await serveMockApi(page, testInfo.api, { now: () => LUNCH });
  await serveOidcIssuer(page);
  await page.route(/\/api\/(auth\/login|me\/customer)$/, (route) => {
    const login = route.request().url().endsWith('/auth/login');
    const data = login ? { state: 'AUTHENTICATED', authIdentityId: 'aid_e2e', provider: 'oidc', sessionToken: null, deviceToken: null, phoneVerificationRequired: true } : { id: 'cus_e2e' };
    return route.fulfill({ status: login ? 200 : 201, json: { data, meta: null, errors: [] } });
  });
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.consoleErrors).toEqual([]);
});

test('signed out: the picker shows the slots and asks to sign in, with no confirm button', async ({ page }, testInfo) => {
  await page.goto('/stalls/stl_mock_lunch');
  await expect(page.getByRole('button', OPEN)).toBeVisible();
  // Only the bookable variant is a booking: the ordinary dishes keep "Thêm", and the court has no "Thêm".
  await expect(page.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thêm Sân cầu lông vào giỏ' })).toHaveCount(0);
  await expect.poll(() => testInfo.api.filter((c) => c.path.includes('/booking/variants/resources')).length).toBe(1);

  await page.getByRole('button', OPEN).click();
  const dialog = page.getByRole('dialog', { name: 'Chọn giờ' });
  await expect(dialog.getByRole('radio', { name: /^13:00–14:00, còn 3 chỗ/ })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: /^14:00–15:00, hết chỗ/ })).toBeDisabled();
  await expect(dialog.getByRole('tab').first()).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.getByRole('link', { name: 'Đăng nhập để giữ chỗ' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Giữ chỗ' })).toHaveCount(0);
  await expect.poll(() => availabilityCalls(testInfo).map((p) => [p.get('channelId'), p.get('regionId')])).toEqual([['sc_mock_ehome3', 'reg_mock_vn']]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('slot-picker-signed-out.png'), fullPage: true });

  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', OPEN)).toBeFocused();
  expect(testInfo.api.filter((c) => c.path.includes('/line-items'))).toEqual([]);
});

test('signed in: choose a slot and a quantity, hold it, and find it in the cart', async ({ page }, testInfo) => {
  await page.goto('/sign-in?returnTo=%2Fstalls%2Fstl_mock_lunch');
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await page.getByRole('button', OPEN).click();
  const dialog = page.getByRole('dialog', { name: 'Chọn giờ' });
  await dialog.getByRole('radio', { name: /^13:00–14:00, còn 3 chỗ/ }).check();
  await expect(dialog.getByRole('button', { name: 'Giữ chỗ' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Tăng số lượng' }).click();
  await expect(dialog.getByRole('group', { name: 'Số lượng' }).getByRole('status')).toHaveText('2');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('slot-picker-signed-in.png'), fullPage: true });

  await dialog.getByRole('button', { name: 'Giữ chỗ' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(/Đã thêm Sân cầu lông vào giỏ/)).toBeVisible();
  await expect.poll(() => testInfo.api.filter((c) => c.method === 'POST' && /\/carts\/[^/]+\/line-items$/.test(c.path)).length).toBe(1);

  // The cart count is the sum of line quantities (ADR-005 D8): one court line held for 2 people reads "2 món".
  await page.getByRole('link', { name: 'Giỏ hàng 2 món' }).click();
  const court = page.getByRole('list', { name: 'Món trong giỏ' }).getByRole('listitem').filter({ hasText: 'Sân cầu lông' });
  await expect(court).toContainText('13:00–14:00');
  await expect(court).toContainText('Giữ chỗ đến 12:45');
  await expect(court.locator('.stepper__value')).toHaveText('2');
});
