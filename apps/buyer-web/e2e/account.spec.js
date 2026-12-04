import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// The account page, the wallet screen and the contact phones (E12-T02, E12-T03; ADR-034 D2, D3) against the mock of the built `GET /me/wallet`: signed out → sign in
// → the balance on the account page → the wallet screen. The mock wallet opens at 200.000 đ; the contact phone mock follows the built store routes and sends the code 246810.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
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

test('signed out → sign in → account page with the wallet balance → wallet screen', async ({ page }, testInfo) => {
  await page.goto('/account');
  expect(testInfo.api.some((c) => c.path.includes('/me/wallet'))).toBe(false);
  await page.getByRole('region', { name: 'Tài khoản của tôi' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/account$/);

  const entry = page.getByRole('region', { name: 'Ví của tôi' });
  await expect(entry.getByText(/200\.000/)).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('account.png'), fullPage: true });

  await entry.getByRole('link', { name: 'Xem ví' }).click();
  await expect(page).toHaveURL(/\/account\/wallet$/);
  await expect(page.getByText('Có thể dùng khi thanh toán')).toBeVisible();
  await expect(page.getByText(/200\.000/).first()).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});

test('signed out → sign in → contact phones: add two, the third is refused by the limit, make primary, verify by code', async ({ page }, testInfo) => {
  await page.goto('/account/contact-phones');
  await page.getByRole('region', { name: 'Số điện thoại liên hệ' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/account\/contact-phones$/);
  const emergency = page.getByRole('region', { name: 'Liên hệ khẩn cấp' });
  await expect(emergency.getByText('Chưa có số nào.')).toBeVisible();
  for (const [name, phone] of [['Mẹ', '0912 345 678'], ['Bố', '0912345679']]) {
    await emergency.getByRole('button', { name: 'Thêm số' }).click();
    await emergency.getByLabel('Tên người liên hệ').fill(name);
    await emergency.getByLabel('Số điện thoại').fill(phone);
    await emergency.getByRole('button', { name: 'Lưu số liên hệ' }).click();
    await expect(emergency.getByText(name, { exact: true })).toBeVisible();
  }
  await expect(emergency.getByText('+84 912 345 678')).toBeVisible();
  await expect(emergency.getByText('Chưa xác minh')).toHaveCount(2);
  await expect(emergency.getByRole('button', { name: 'Thêm số' })).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('contact-phones.png'), fullPage: true });

  await emergency.getByRole('button', { name: 'Đặt làm số chính: Bố' }).click();
  await expect(emergency.getByRole('button', { name: 'Đặt làm số chính: Bố' })).toHaveCount(0);

  await emergency.getByRole('button', { name: 'Xác minh Mẹ' }).click();
  const panel = emergency.getByRole('form', { name: 'Xác minh số +84 912 345 678' });
  await panel.getByRole('button', { name: 'Gửi mã' }).click();
  await panel.getByLabel(/^Mã xác nhận gửi đến/).fill('246810');
  await panel.getByRole('button', { name: 'Xác minh' }).click();
  await expect(emergency.getByText('Đã xác minh')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
});
