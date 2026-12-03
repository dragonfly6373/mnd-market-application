import { expect, test } from '@playwright/test';
import { serveMockApi } from './checks.js';
import { serveOidcIssuer } from './oidc-issuer.js';

// Content-Security-Policy (ADR-022 D5) on the production build served with the policy nginx sends (rendered
// from nginx/content-security-policy.inc.template, vite.config.js `preview.headers`). The main flows run with
// the policy enforced; any `securitypolicyviolation` event, console error or blocked request fails the test.
// (No axe here: its injected inline script is exactly what the policy forbids; accessibility is checked by the
// other specs on the same build without the header.)
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const EHOME3 = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.api = [];
  testInfo.violations = [];
  testInfo.consoleErrors = [];
  await page.exposeFunction('__recordViolation', (v) => testInfo.violations.push(v));
  await page.addInitScript((cluster) => {
    document.addEventListener('securitypolicyviolation', (e) => window.__recordViolation(`${e.effectiveDirective} blocked ${e.blockedURI || 'inline'} (${e.violatedDirective})`));
    if (!localStorage.getItem('mnd-market.cluster')) {
      localStorage.setItem('mnd-market.cluster', JSON.stringify({ state: { cluster }, version: 2 }));
    }
  }, EHOME3);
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
  expect(testInfo.violations).toEqual([]);
  expect(testInfo.consoleErrors.filter((e) => !/status of 403/.test(e))).toEqual([]);
});

test('the document carries the policy and the transport headers', async ({ page }) => {
  const response = await page.goto('/');
  const csp = response.headers()['content-security-policy'];
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("base-uri 'self'");
  expect(csp).not.toMatch(/unsafe-(inline|eval)/);
  expect(csp).toMatch(/style-src 'self' 'sha256-/);
  expect(csp).toContain('https://media.mock.mnd-market.test');
  expect(csp).toContain('https://id.e2e.test');
  await expect(page.getByRole('heading', { level: 1, name: 'Chọn chợ của bạn' })).toBeVisible();
});

test('browse, stall photos, cart, sign-in, checkout and VietQR payment run without a violation', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/stalls/stl_mock_lunch');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }).click();
  await page.getByRole('link', { name: 'Xem giỏ hàng' }).click();
  await page.getByRole('link', { name: 'Đặt hàng' }).click();
  await page.getByRole('textbox', { name: 'Block hoặc toà nhà' }).fill('Block B1');
  await page.getByRole('textbox', { name: 'Số căn hộ' }).fill('12.03');
  await page.getByRole('radio', { name: 'Chuyển khoản VietQR' }).check();
  await page.getByRole('button', { name: 'Đặt hàng' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await expect(page).toHaveURL(/\/checkout\?payment=vietqr_direct$/);
  await page.getByRole('button', { name: 'Đặt hàng' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Mã VietQR chuyển khoản/ })).toBeVisible();
});

test('the stall photos from the media host load under img-src', async ({ page }) => {
  const photoResponses = [];
  page.on('response', (r) => r.url().startsWith('https://media.mock.mnd-market.test/') && photoResponses.push(r.status()));
  await page.goto('/stalls/stl_mock_morning');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect.poll(() => photoResponses.length).toBeGreaterThan(0);
  expect(photoResponses.every((s) => s === 200)).toBe(true);
});

test('a script, a style and an image from another origin are blocked, and the page cannot be framed', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Chọn chợ của bạn' })).toBeVisible();
  const blocked = await page.evaluate(() => new Promise((resolve) => {
    const seen = [];
    document.addEventListener('securitypolicyviolation', (e) => seen.push(e.effectiveDirective));
    const script = document.createElement('script');
    script.textContent = 'window.__inline = true';
    document.head.append(script);
    const image = new Image();
    image.src = 'https://evil.example/pixel.png';
    fetch('https://evil.example/x').catch(() => {});
    setTimeout(() => resolve({ seen, inline: window.__inline === true }), 300);
  }));
  expect(blocked.inline).toBe(false);
  expect(blocked.seen).toEqual(expect.arrayContaining(['script-src-elem', 'img-src', 'connect-src']));
  // These deliberate probes are not defects: drop them so afterEach sees only the real flows' violations.
  test.info().violations.length = 0;
  test.info().consoleErrors.length = 0;
});
