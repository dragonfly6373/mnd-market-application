import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// Public reviews of a product (E03-T05, ADR-015 D7, D8) on the stall page: open the panel, sort, sign in from the
// panel's own link (the session lives in memory, so there is no reload after sign-in), mark a review helpful and
// report it. The mock's `p_mock_07` has one review by another buyer.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const OPEN = { name: 'Xem đánh giá Cơm gà xối mỡ' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.clock.setFixedTime(LUNCH);
  await page.addInitScript((cluster) => localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 })), EHOME3);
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

test('product reviews: open, sort, sign in from the panel, helpful and report', async ({ page }, testInfo) => {
  await page.goto('/stalls/stl_mock_lunch');
  await expect(page.getByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeVisible();
  expect(testInfo.api.some((c) => c.path.includes('/reviews'))).toBe(false);

  await page.getByRole('button', OPEN).click();
  const list = page.getByRole('list', { name: 'Đánh giá Cơm gà xối mỡ' });
  await expect(list.getByText('Món nóng, vừa miệng, giao nhanh. Sẽ ủng hộ tiếp.')).toBeVisible();
  await expect(list.getByText('Cảm ơn bạn đã ủng hộ!')).toBeVisible();
  await expect(page.getByRole('button', { name: /Báo cáo/ })).toHaveCount(0);
  await page.getByLabel('Sắp xếp').selectOption('highest');
  await expect(list.getByText('Rất ngon')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('product-reviews.png'), fullPage: true });

  // Sign in from the panel's own link; the sign-in returns to the stall page inside the app.
  await page.getByText(/để chọn hữu ích/).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/stalls\/stl_mock_lunch$/);
  await page.getByRole('button', OPEN).click();
  await page.getByRole('button', { name: 'Hữu ích (3)' }).click();
  await expect(page.getByRole('button', { name: 'Hữu ích (4)' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Hữu ích (4)' }).click();
  await expect(page.getByRole('button', { name: 'Hữu ích (3)' })).toBeVisible();

  await page.getByRole('button', { name: 'Báo cáo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Báo cáo đánh giá' });
  await dialog.getByRole('button', { name: 'Gửi báo cáo' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Vui lòng chọn lý do.');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('radio', { name: 'Spam hoặc quảng cáo' }).check();
  await dialog.getByRole('button', { name: 'Gửi báo cáo' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Đã báo cáo')).toBeVisible();
});
