import { expect, test } from '@playwright/test';
import { axeViolations, horizontalOverflow, serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// Pending surveys (E04-T02, ADR-016 D2, D3, D8): signed out → sign in from the page's own link (the session lives in
// memory, so no reload after sign-in) → the list with the stall names → skip one behind the confirmation. The mock
// seeds two invitations for the buyer's delivered orders.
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
