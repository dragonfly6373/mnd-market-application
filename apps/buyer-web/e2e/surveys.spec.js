import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// Pending surveys (E04-T02, ADR-016 D2, D3, D8): signed out → sign in from the page's own link (the session lives in
// memory, so no reload after sign-in) → the list with the stall names → skip one behind the confirmation. The mock
// seeds two invitations for the buyer's delivered orders.
// An order with no seller rating yet answers 404, by the built contract (E03-T03).
// An identified-only route answers 404 for a confidential survey (E16-T27; E04-T05 shows "needs the receipt code").
const EXPECTED_404 = /^Failed to load resource: .* 404 .*\/api\/(orders\/[^/]+\/seller-rating|me\/feedback\/surveys\/[^/]+\/response)$/;
const LUNCH = new Date('2026-11-23T12:30:00+07:00');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.consoleErrors = [];
  page.on('console', (message) => {
    const text = `${message.text()} ${message.location().url}`;
    if (message.type() === 'error' && !EXPECTED_404.test(text)) testInfo.consoleErrors.push(text);
  });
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

test('signed out on the surveys page → sign in → the pending list → skip one', async ({ page }, testInfo) => {
  await page.goto('/surveys');
  const main = page.getByRole('region', { name: 'Khảo sát' });
  await expect(main.getByText('Đăng nhập để xem khảo sát')).toBeVisible();
  expect(testInfo.api.some((c) => c.path.includes('/surveys'))).toBe(false);

  await main.getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/surveys$/);
  const list = page.getByRole('list', { name: 'Khảo sát' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByText('Cơm Nhà Lan')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('surveys.png'), fullPage: true });

  await page.getByRole('button', { name: 'Bỏ qua khảo sát Góp ý nhanh' }).click();
  await page.getByRole('dialog', { name: 'Bỏ qua khảo sát?' }).getByRole('button', { name: 'Bỏ qua' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list.getByText('Góp ý nhanh')).toHaveCount(0);

  // The account menu opens the page again, inside the app.
  await page.getByRole('link', { name: 'Trang chủ' }).click();
  await page.getByRole('banner').locator('summary').click();
  await page.getByRole('banner').getByRole('link', { name: 'Khảo sát' }).click();
  await expect(page).toHaveURL(/\/surveys$/);
  await expect(page.getByRole('list', { name: 'Khảo sát' }).getByRole('listitem')).toHaveCount(1);
});

// E04-T03 (ADR-016 D4–D7): answer a survey from the pending list: a required question, a condition, the profile
// screen with the notice, and the one-time receipt code. Navigation stays inside the app after sign-in.
test('answer a survey: pages, a required question, a condition, the receipt', async ({ page }, testInfo) => {
  await page.goto('/surveys');
  await page.getByRole('region', { name: 'Khảo sát' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await page.getByRole('list', { name: 'Khảo sát' }).getByRole('link', { name: 'Trả lời' }).first().click();
  await expect(page).toHaveURL(/\/surveys\/sv_mock_csat\?invitation=inv_mock_1$/);
  const form = page.getByRole('form', { name: 'Khảo sát sau giao hàng' });
  await expect(form.getByText('Bước 1/3')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await form.getByRole('button', { name: 'Tiếp' }).click();
  await expect(form.getByRole('alert')).toHaveText('Vui lòng trả lời câu hỏi này.');

  const nps = form.getByRole('radiogroup', { name: 'Bạn có sẵn lòng giới thiệu quán này không?' });
  await nps.getByRole('radio', { name: '10', exact: true }).check();
  await form.getByRole('button', { name: 'Tiếp' }).click();
  await expect(form.getByText('Điều gì khiến bạn chưa hài lòng?')).toHaveCount(0);
  await form.getByRole('checkbox', { name: 'Hương vị' }).check();
  await form.getByRole('button', { name: 'Tiếp' }).click();
  await form.getByRole('textbox', { name: 'Bạn muốn nhắn gì cho quán?' }).fill('Ngon lắm');
  await form.getByRole('button', { name: 'Tiếp' }).click();
  await expect(form.getByText('Câu trả lời giúp gian hàng cải thiện món ăn.')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await form.getByRole('button', { name: 'Gửi' }).click();

  await expect(page.getByRole('heading', { name: 'Cảm ơn bạn đã trả lời khảo sát' })).toBeVisible();
  await expect(page.getByLabel('Mã biên nhận')).toHaveText('RC-MOCK-0001');
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('survey-receipt.png'), fullPage: true });
  await page.getByRole('link', { name: 'Về danh sách khảo sát' }).click();
  // `exact` keeps the answered-history list ("Khảo sát đã trả lời") out of the count: it now holds this survey.
  await expect(page.getByRole('list', { name: 'Khảo sát', exact: true }).getByRole('listitem')).toHaveCount(1);
});

test('the card "Khảo sát về đơn này" on a delivered order opens the form', async ({ page }) => {
  await page.goto('/orders/order_mock_past_1');
  await page.getByRole('region', { name: 'Chi tiết đơn hàng' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await page.getByRole('region', { name: 'Khảo sát về đơn này' }).getByRole('link', { name: 'Trả lời' }).click();
  await expect(page.getByRole('form', { name: 'Khảo sát sau giao hàng' })).toBeVisible();
});

// E04-T04 (ADR-016 D10, D11): answer the short confidential survey, then find it in the answered history and read it
// back with the receipt code, which the page shows once.
test('answered history and my answers by receipt code', async ({ page }) => {
  await page.goto('/surveys');
  await page.getByRole('region', { name: 'Khảo sát' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await page.getByRole('list', { name: 'Khảo sát' }).getByRole('link', { name: 'Trả lời' }).nth(1).click();
  const form = page.getByRole('form', { name: 'Góp ý nhanh' });
  await form.getByRole('radio', { name: '5', exact: true }).check();
  await form.getByRole('button', { name: 'Gửi' }).click();
  const code = (await page.getByLabel('Mã biên nhận').textContent()).trim();
  expect(code).toMatch(/^RC-MOCK-/);
  await page.getByRole('link', { name: 'Về danh sách khảo sát' }).click();

  const history = page.getByRole('list', { name: 'Khảo sát đã trả lời' });
  await expect(history.getByText('Góp ý nhanh')).toBeVisible();
  await history.getByRole('button', { name: 'Xem câu trả lời của tôi Góp ý nhanh' }).click();
  await expect(history.getByRole('alert')).toHaveText('Câu trả lời ẩn danh chỉ xem được bằng mã biên nhận.');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);

  await page.getByLabel('Mã biên nhận').fill(code);
  await page.getByRole('button', { name: 'Xem', exact: true }).click();
  await expect(page.getByText('Bạn chấm mấy sao cho bữa sáng?')).toBeVisible();
  await page.getByRole('button', { name: 'Rút lại câu trả lời' }).click();
  await page.getByRole('dialog', { name: 'Rút lại câu trả lời?' }).getByRole('button', { name: 'Rút lại' }).click();
  await expect(page.getByText('Đã rút lại câu trả lời của bạn.')).toBeVisible();
});

// E04-T06 (ADR-020, backend E16-T20): a rewarded survey. The notice line is shown before the first answer; the receipt
// holds a pending reward until one re-read of the answered list finds the code; the code is copied and shows in the
// answered history. The session lives in memory: sign in from the survey's own link and stay inside the app.
test('rewarded survey: the notice line, the pending code, the re-read, the copy and the history', async ({ page, context }, testInfo) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/surveys/sv_mock_reward');
  await page.getByRole('region', { name: 'Khảo sát' }).getByRole('link', { name: 'Đăng nhập' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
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
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('THUONG-MOCK-0001');
  await expect.poll(() => testInfo.api.filter((c) => c.path.includes('/me/feedback/surveys/answered?')).length).toBeGreaterThanOrEqual(1);

  await page.getByRole('link', { name: 'Về danh sách khảo sát' }).click();
  const history = page.getByRole('list', { name: 'Khảo sát đã trả lời' });
  await expect(history.getByText('THUONG-MOCK-0001')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});
