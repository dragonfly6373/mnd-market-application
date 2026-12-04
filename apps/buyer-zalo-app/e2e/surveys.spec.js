import { expect, test } from '@playwright/test';
import { BUILDS } from './builds.js';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { APP_ID, ORIGIN, serveMiniApp } from './zalo-host.js';

// Pending surveys in the Mini App at 360 px (E04-T02, ADR-016 D2, D3, D8): sign in with Zalo with the page as
// `returnTo` (the session lives in memory, so no reload after sign-in), see the list, skip one behind the confirmation,
// and reach the page again from the account bar.
const BASE = `${ORIGIN}/zapps/${APP_ID}`;
// An order with no seller rating yet answers 404, by the built contract (E03-T03); Chromium names only the status.
const EXPECTED_404 = (message) => / 404 /.test(message.text()) && /\/api\/(orders\/[^/]+\/seller-rating|me\/feedback\/surveys\/[^/]+\/response)$/.test(message.location().url);
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.offOrigin = [];
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => message.type() === 'error' && !EXPECTED_404(message) && testInfo.consoleErrors.push(message.text()));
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

test('pending surveys: sign in, the list, skip one, and the account bar', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/sign-in?returnTo=%2Fsurveys`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await expect(page).toHaveURL(`${BASE}/surveys`);
  const list = page.getByRole('list', { name: 'Khảo sát' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByText('Cơm Nhà Lan')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('surveys.png'), fullPage: true });

  await page.getByRole('button', { name: 'Bỏ qua khảo sát Góp ý nhanh' }).click();
  await page.getByRole('dialog', { name: 'Bỏ qua khảo sát?' }).getByRole('button', { name: 'Bỏ qua' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);

  const bar = page.locator('.app-bar');
  await bar.getByText('Tài khoản', { exact: true }).click();
  await bar.getByRole('link', { name: 'Khảo sát' }).click();
  await expect(page).toHaveURL(`${BASE}/surveys`);
});

// E04-T03 (ADR-016 D4–D7) in the Mini App at 360 px: answer from the pending list and see the one-time receipt.
test('answer a survey: pages, a required question, a condition, the receipt', async ({ page }, testInfo) => {
  await page.goto(`${BASE}/sign-in?returnTo=%2Fsurveys`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await page.getByRole('list', { name: 'Khảo sát' }).getByRole('link', { name: 'Trả lời' }).first().click();
  await expect(page).toHaveURL(`${BASE}/surveys/sv_mock_csat?invitation=inv_mock_1`);
  const form = page.getByRole('form', { name: 'Khảo sát sau giao hàng' });
  await expect(form.getByText('Bước 1/3')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await form.getByRole('button', { name: 'Tiếp' }).click();
  await expect(form.getByRole('alert')).toHaveText('Vui lòng trả lời câu hỏi này.');

  const nps = form.getByRole('radiogroup', { name: 'Bạn có sẵn lòng giới thiệu quán này không?' });
  await nps.getByRole('radio', { name: '10', exact: true }).check();
  await form.getByRole('button', { name: 'Tiếp' }).click();
  await form.getByRole('checkbox', { name: 'Hương vị' }).check();
  await form.getByRole('button', { name: 'Tiếp' }).click();
  await form.getByRole('textbox', { name: 'Bạn muốn nhắn gì cho quán?' }).fill('Ngon lắm');
  await form.getByRole('button', { name: 'Tiếp' }).click();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await form.getByRole('button', { name: 'Gửi' }).click();
  await expect(page.getByLabel('Mã biên nhận')).toHaveText('RC-MOCK-0001');
  await page.screenshot({ path: testInfo.outputPath('survey-receipt.png'), fullPage: true });
  await page.getByRole('link', { name: 'Về danh sách khảo sát' }).click();
  // `exact` keeps the answered-history list ("Khảo sát đã trả lời") out of the count.
  await expect(page.getByRole('list', { name: 'Khảo sát', exact: true }).getByRole('listitem')).toHaveCount(1);
});

test('the card "Khảo sát về đơn này" on a delivered order opens the form', async ({ page }) => {
  await page.goto(`${BASE}/sign-in?returnTo=%2Forders%2Forder_mock_past_1`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await page.getByRole('region', { name: 'Khảo sát về đơn này' }).getByRole('link', { name: 'Trả lời' }).click();
  await expect(page.getByRole('form', { name: 'Khảo sát sau giao hàng' })).toBeVisible();
});

// E04-T04 (ADR-016 D10, D11) at 360 px: answer the short confidential survey, find it in the answered history and read
// it back with the receipt code.
test('answered history and my answers by receipt code', async ({ page }) => {
  await page.goto(`${BASE}/sign-in?returnTo=%2Fsurveys`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  await page.getByRole('list', { name: 'Khảo sát' }).getByRole('link', { name: 'Trả lời' }).nth(1).click();
  const form = page.getByRole('form', { name: 'Góp ý nhanh' });
  await form.getByRole('radio', { name: '5', exact: true }).check();
  await form.getByRole('button', { name: 'Gửi' }).click();
  const code = (await page.getByLabel('Mã biên nhận').textContent()).trim();
  await page.getByRole('link', { name: 'Về danh sách khảo sát' }).click();

  const history = page.getByRole('list', { name: 'Khảo sát đã trả lời' });
  await expect(history.getByText('Góp ý nhanh')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.getByLabel('Mã biên nhận').fill(code);
  await page.getByRole('button', { name: 'Xem', exact: true }).click();
  await expect(page.getByText('Bạn chấm mấy sao cho bữa sáng?')).toBeVisible();
});

// E04-T06 (ADR-020, backend E16-T20): a rewarded survey. The notice line is shown before the first answer; the receipt
// holds a pending reward until one re-read of the answered list finds the code; the code is copied and shows in the
// answered history. The session lives in memory: sign in from the survey's own link and stay inside the app.
test('rewarded survey: the notice line, the pending code, the re-read, the copy and the history', async ({ page, context }, testInfo) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`${BASE}/sign-in?returnTo=%2Fsurveys%2Fsv_mock_reward`);
  await page.getByRole('button', { name: 'Tiếp tục với Zalo' }).click();
  const form = page.getByRole('form', { name: 'Khảo sát có quà' });
  await expect(form.getByRole('note')).toContainText('không bao giờ phụ thuộc vào câu trả lời');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await form.getByRole('radio', { name: '5', exact: true }).check();
  await form.getByRole('button', { name: 'Gửi' }).click();

  const reward = page.getByRole('group', { name: 'Mã thưởng' });
  await expect(reward).toContainText('đang được cấp');
  expect(await axeViolations(page)).toEqual([]);
  await reward.getByRole('button', { name: 'Kiểm tra lại mã thưởng' }).click();
  await expect(reward.getByText('THUONG-MOCK-0001')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('survey-reward.png'), fullPage: true });
  await reward.getByRole('button', { name: 'Sao chép mã thưởng' }).click();
  await expect(reward.getByRole('button', { name: 'Sao chép mã thưởng' })).toHaveText('Đã sao chép');
  await expect.poll(() => testInfo.api.filter((c) => c.path.includes('/me/feedback/surveys/answered?')).length).toBeGreaterThanOrEqual(1);

  await page.getByRole('link', { name: 'Về danh sách khảo sát' }).click();
  const history = page.getByRole('list', { name: 'Khảo sát đã trả lời' });
  await expect(history.getByText('THUONG-MOCK-0001')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});
