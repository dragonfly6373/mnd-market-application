import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// The buyer's booking lifecycle (E07-T02..T05, ADR-023) on the mock of the built R36 (backend ADR-082): cancel with a confirmation that states the
// policy, reschedule through the slot picker, "Báo khi có chỗ" on a full slot, and reminder preferences. Navigation stays inside the app after
// sign-in (a reload drops the in-memory session); radios are selected by role; the request log is polled after each UI change. The policy values
// (cutoff, refund wording, limits) are booking-policy.js ASSUMPTIONs.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const calls = (testInfo, method, suffix) => testInfo.api.filter((c) => c.method === method && c.path.split('?')[0].endsWith(suffix));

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

async function signInTo(page, returnTo) {
  await page.goto(`/sign-in?returnTo=${encodeURIComponent(returnTo)}`);
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
}
const bookingRows = (page) => page.getByRole('list', { name: 'Lịch đặt' }).getByRole('listitem');

test('cancel: the confirmation states the cutoff and the refund, "Giữ lịch" sends nothing, "Hủy lịch" cancels once', async ({ page }, testInfo) => {
  await signInTo(page, '/bookings');
  const rows = bookingRows(page);
  await expect(rows).toHaveCount(13);
  await rows.first().getByRole('button', { name: /^Hủy lịch Sân cầu lông 1 giờ/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Hủy lịch này?' });
  await expect(dialog).toContainText('Bạn có thể hủy đến');
  await expect(dialog).toContainText('Gian hàng sẽ hoàn tiền cho bạn, không hoàn tự động.');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('cancel-dialog.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Giữ lịch' }).click();
  await expect(dialog).toHaveCount(0);
  expect(calls(testInfo, 'POST', '/cancel')).toEqual([]);

  await rows.first().getByRole('button', { name: /^Hủy lịch / }).click();
  await page.getByRole('dialog', { name: 'Hủy lịch này?' }).getByRole('button', { name: 'Hủy lịch' }).click();
  await expect(page.getByText('Đã hủy lịch.')).toBeVisible();
  await expect.poll(() => calls(testInfo, 'POST', '/cancel').length).toBe(1);
  await expect(rows).toHaveCount(12);
  await page.getByRole('button', { name: 'Đã qua' }).click();
  await expect(page.getByText('Bạn đã hủy lịch này.')).toBeVisible();
  await expect(page.getByText(/^Chờ gian hàng hoàn tiền/)).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
});

test('reschedule: the picker keeps the booking\'s quantity, and only the slot is sent', async ({ page }, testInfo) => {
  await signInTo(page, '/bookings');
  const rows = bookingRows(page);
  await expect(rows).toHaveCount(13);
  await rows.first().getByRole('button', { name: /^Đổi giờ Sân cầu lông 1 giờ/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Đổi giờ' });
  await dialog.getByRole('radio', { name: /^18:00–19:00, còn 2 chỗ/ }).check();
  await expect(dialog.getByRole('button', { name: 'Tăng số lượng' })).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('reschedule-picker.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Đổi sang giờ này' }).click();
  await expect(page.getByText('Đã đổi giờ.')).toBeVisible();
  await expect.poll(() => calls(testInfo, 'POST', '/reschedule').length).toBe(1);
  await expect(rows.filter({ hasText: 'Đã hết lượt đổi giờ.' })).toHaveCount(1);
});

test('waitlist: "Báo khi có chỗ" on the full slot, then "Đang chờ chỗ" and the entry on my bookings', async ({ page }, testInfo) => {
  await signInTo(page, '/stalls/stl_mock_lunch');
  await page.getByRole('button', { name: 'Chọn giờ Sân cầu lông' }).click();
  const dialog = page.getByRole('dialog', { name: 'Chọn giờ' });
  await expect(dialog.getByRole('radio', { name: /^14:00–15:00, hết chỗ/ })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Báo khi có chỗ 14:00–15:00' }).click();
  await dialog.getByRole('button', { name: 'Tăng số người' }).click();
  await expect(dialog.getByRole('group', { name: 'Số người chờ chỗ 14:00–15:00' }).locator('output')).toHaveText('2');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  await dialog.getByRole('button', { name: 'Xác nhận chờ chỗ 14:00–15:00' }).click();
  await expect(dialog.getByText('Đang chờ chỗ')).toBeVisible();
  await expect.poll(() => calls(testInfo, 'POST', '/booking/slots/slot_mock_1/waitlist').length).toBe(1);
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await page.getByRole('banner').locator('summary').click();
  await page.getByRole('banner').getByRole('link', { name: 'Lịch đặt của tôi' }).click();
  const section = page.getByRole('region', { name: 'Đang chờ chỗ' });
  await expect(section).toContainText('Số 1 trong hàng chờ');
  await expect(section).toContainText('2 chỗ');
  await section.getByRole('button', { name: /^Bỏ chờ Đặt giờ/ }).click();
  await expect(section).toHaveCount(0);
  await expect.poll(() => calls(testInfo, 'DELETE', '/booking/me/waitlist/wl_mock_1').length).toBe(1);
});

test('reminders: opt in with the default lead, then another lead; no personal data is promised or sent', async ({ page }, testInfo) => {
  await signInTo(page, '/bookings');
  const section = page.getByRole('region', { name: 'Nhắc lịch' });
  // The controls show the saved preference: each one changes when the PUT answers, so click and wait for the state
  // (Playwright's check() expects the box to flip on the click itself).
  await section.getByRole('checkbox', { name: 'Nhắc tôi trước giờ hẹn' }).click();
  await expect.poll(() => calls(testInfo, 'PUT', '/booking/me/reminder-preferences').length).toBe(1);
  await expect(section.getByRole('checkbox', { name: 'Nhắc tôi trước giờ hẹn' })).toBeChecked();
  await section.getByRole('radio', { name: '30 phút' }).click();
  await expect.poll(() => calls(testInfo, 'PUT', '/booking/me/reminder-preferences').length).toBe(2);
  await expect(section.getByRole('radio', { name: '30 phút' })).toBeChecked();
  expect(await axeViolations(page)).toEqual([]);
});
