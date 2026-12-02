import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Public reviews of a product (E03-T05, ADR-015 D7, D8) in the Mini App at 360 px: open the panel, sort, sign in
// with Zalo from the panel's own link (the session lives in memory: no reload after sign-in), mark a review
// helpful and report it. The mock's `p_mock_07` (the lunch stall) has one review by another buyer.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const OPEN = { name: 'Xem đánh giá Cơm gà xối mỡ' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && testInfo.consoleErrors.push(message.text()));
  page.on('pageerror', (error) => testInfo.consoleErrors.push(String(error)));
  await page.addInitScript((cluster) => {
    if (!localStorage.getItem('mnd-market.cluster')) localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 }));
    window.__zaloStandIn = { accessToken: 'zat_lan', phoneToken: 'pht_900000123' };
  }, EHOME3);
  await serveMiniApp(page, testInfo.offOrigin, BUILDS.zaloStandIn.www);
  await serveMockApi(page, testInfo.api);
});

// eslint-disable-next-line no-empty-pattern
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.offOrigin).toEqual([]);
  expect(testInfo.consoleErrors).toEqual([]);
});

test('product reviews: open, sort, sign in from the panel, helpful and report', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/stalls/stl_mock_lunch`);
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

  await page.getByText(/để chọn hữu ích/).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await expect(page).toHaveURL(`${BASE}/stalls/stl_mock_lunch`);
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
