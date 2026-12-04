import { createQueryClient, createStorefrontApiClient, toClusterSummary, useCartStore, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Checkout (E02-T06, ADR-006) against the cart mock: built prepare and completion; provisional R12 details
// and E07-T19 rules. 12:30: the lunch stall (delivery only) is open.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const json = (data, status = 200) => new Response(JSON.stringify({ data, meta: null, errors: [] }), { status, headers: { 'Content-Type': 'application/json' } });

const refuseCompletion = (mock, reason, status) => async (url, init) =>
  String(url).endsWith('/checkout/complete')
    ? new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'DOMAIN_CONFLICT', message: 'x', reason }] }), { status, headers: { 'Content-Type': 'application/json' } })
    : mock(url, init);

let clock;
function renderAt(path, { mock, signIn, callbackUrl, intercept } = {}) {
  const calls = [];
  const fetchImpl = vi.fn(async (url, init) => {
    const u = new URL(String(url), 'http://x');
    calls.push({ method: init.method ?? 'GET', path: u.pathname, body: init.body ? JSON.parse(init.body) : null });
    return (await intercept?.(u)) ?? mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} signIn={signIn} callbackUrl={callbackUrl} />,
  );
  return { ...view, router, calls };
}

async function addLunchDish(user, mock) {
  const view = renderAt('/stalls/stl_mock_lunch', { mock });
  await user.click(await screen.findByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }));
  await screen.findByText(/Đã thêm Cơm gà xối mỡ vào giỏ/);
  view.unmount();
}

const signedIn = () => {
  useSessionStore.getState().signIn('id-token-1');
  useSessionStore.getState().setCustomerId('cus_1');
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  clock = LUNCH;
  vi.setSystemTime(LUNCH);
  localStorage.clear();
  sessionStorage.clear();
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('buyer-web checkout (ADR-006)', () => {
  it.each([
    ['surveyRewardBoundToAnotherCustomer', 409, /đã gắn với một tài khoản khác/, 'Về giỏ hàng để bỏ mã', '/cart'],
    ['surveyRewardNeedsAccount', 409, /chỉ dùng được khi đã đăng nhập/, 'Đăng nhập', '/sign-in'],
  ])('a survey reward refusal at placement (%s) shows its copy and the way on', async (reason, status, copy, linkName, target) => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => clock });
    signedIn();
    await addLunchDish(user, mock);
    const { router } = renderAt('/checkout', { mock: (url, init) => (String(url).endsWith('/checkout/complete') ? refuseCompletion(mock, reason, status)(url, init) : mock(url, init)) });
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'A');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '1');
    await user.click(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(await screen.findByText(copy)).toBeTruthy();
    expect(useCartStore.getState().entryFor('stl_mock_lunch')).not.toBeNull();
    await user.click(screen.getByRole('link', { name: linkName }));
    await waitFor(() => expect(router.state.location.pathname).toBe(target));
  });


  it('a stall with a delivery fee: the first placement stops on the unseen fee, then the order is placed with the server total (ADR-032)', async () => {
    const user = userEvent.setup();
    const DESSERT = new Date('2026-11-23T16:00:00+07:00');
    clock = DESSERT;
    vi.setSystemTime(DESSERT);
    const mock = createStorefrontMockFetch({ now: () => DESSERT });
    signedIn();
    const { router, calls } = renderAt('/stalls/stl_mock_dessert', { mock });
    await user.click(await screen.findByRole('button', { name: 'Thêm Chè thái vào giỏ' }));
    await user.click(await screen.findByRole('link', { name: /^Giỏ hàng/ }));
    await user.click(await screen.findByRole('link', { name: 'Đặt hàng' }));
    await user.click(await screen.findByRole('radio', { name: 'Giao tận nơi' }));
    await user.type(screen.getByRole('textbox', { name: 'Block hoặc toà nhà' }), 'A2');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '04.12');
    await user.click(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    // The fee was not known before: nothing is completed, the cart is re-read and the buyer sees it.
    expect(await screen.findByText('Giỏ hàng cần cập nhật trước khi đặt hàng.')).toBeTruthy();
    expect(await screen.findByText(/Phí giao hàng 10\.000/)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Giao tận nơi' }).closest('.choice').textContent).toContain('Phí giao hàng: 10.000');
    expect(calls.some((call) => call.path.endsWith('/checkout/complete'))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/\/orders\/.+\/payment$/));
    expect(calls.filter((call) => call.path.endsWith('/checkout/complete'))).toHaveLength(1);
  });

  it('signed in: from the cart to the order, saving the details, preparing, and completing once', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => clock });
    signedIn();
    await addLunchDish(user, mock);

    const { router, calls, container } = renderAt('/cart', { mock });
    await user.click(await screen.findByRole('link', { name: 'Đặt hàng' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Đặt hàng' })).toBeTruthy();
    // The lunch stall delivers only: that mode is chosen; nothing is paid yet.
    expect(screen.getByRole('radio', { name: 'Giao tận nơi' }).checked).toBe(true);
    expect(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }).checked).toBe(false);
    expect(await axeViolations(container)).toEqual([]);

    // Client checks first, in Vietnamese, focusing the first field.
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(screen.getByText('Nhập block hoặc toà nhà.')).toBeTruthy();
    expect(screen.getByText('Chọn cách thanh toán.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Block hoặc toà nhà' }));
    expect(calls.some((c) => c.path.endsWith('/fulfillment'))).toBe(false);

    await user.type(screen.getByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block A2');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '04.12');
    await user.click(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/orders/order_mock_1/payment');
    // E02-T07: the order read gives cash instructions.
    expect(await screen.findByText(/bằng tiền mặt khi nhận món/)).toBeTruthy();
    const checkoutCalls = calls.filter((c) => c.method !== 'GET').map((c) => [c.method, c.path, c.body]);
    expect(checkoutCalls).toEqual([
      ['PUT', '/api/carts/cart_mock_1/fulfillment', { mode: 'SELF_DELIVERY', address: { block: 'Block A2', unit: '04.12' } }],
      ['POST', '/api/carts/cart_mock_1/checkout', { providerId: 'cod' }],
      ['POST', '/api/carts/cart_mock_1/checkout/complete', { sessionId: expect.stringMatching(/^ps_mock_/) }],
    ]);
    expect(useCartStore.getState().entryFor('stl_mock_lunch')).toBeNull();
    expect(screen.getByRole('link', { name: 'Giỏ hàng' })).toBeTruthy();
    // The address was sent, never stored.
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/Block A2|04\.12/);
  });

  it('as a guest: sign-in on 403 signInRequired, then back on the filled form with the payment choice, and one order', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => clock });
    await addLunchDish(user, mock);

    const available = { available: true, start: vi.fn(() => new Promise(() => {})), clearStale: vi.fn(), complete: vi.fn() };
    const first = renderAt('/checkout', { mock, signIn: available });
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block B1');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '12.03');
    await user.type(screen.getByRole('textbox', { name: 'Ghi chú cho gian hàng (không bắt buộc)' }), 'Gọi trước khi giao');
    await user.click(screen.getByRole('radio', { name: 'Chuyển khoản VietQR' }));
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(await screen.findByText('Đăng nhập để đặt món. Giỏ hàng và thông tin nhận món của bạn được giữ lại.')).toBeTruthy();
    expect(first.router.state.location).toMatchObject({ pathname: '/sign-in', search: '?returnTo=%2Fcheckout%3Fpayment%3Dvietqr_direct' });
    first.unmount();

    // The redirect comes back: login, customer, claim, then /checkout with the saved details.
    const signIn = { available: true, start: vi.fn(), clearStale: vi.fn(), complete: vi.fn(async () => ({ idToken: 'id-token-1', returnTo: '/checkout?payment=vietqr_direct' })) };
    const intercept = (u) => {
      if (u.pathname === '/api/auth/login') return json({ state: 'AUTHENTICATED', sessionToken: null, deviceToken: null, phoneVerificationRequired: true });
      if (u.pathname === '/api/me/customer') return json({ id: 'cus_1' }, 201);
      return undefined;
    };
    const second = renderAt('/auth/callback', { mock, signIn, callbackUrl: 'http://localhost/auth/callback?code=c&state=s', intercept });
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Block hoặc toà nhà' }).value).toBe('Block B1'));
    await waitFor(() => expect(useCartStore.getState().entryFor('stl_mock_lunch')?.guestToken).toBeNull());
    expect(screen.getByRole('textbox', { name: 'Số căn hộ' }).value).toBe('12.03');
    expect(screen.getByRole('textbox', { name: 'Ghi chú cho gian hàng (không bắt buộc)' }).value).toBe('Gọi trước khi giao');
    expect(screen.getByRole('radio', { name: 'Chuyển khoản VietQR' }).checked).toBe(true);
    // Nothing is submitted for the buyer.
    expect(second.calls.filter((c) => c.path.endsWith('/checkout/complete'))).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeTruthy();
    expect(await screen.findByRole('img', { name: /^Mã VietQR chuyển khoản/ })).toBeTruthy();
    expect(second.calls.filter((c) => c.path.endsWith('/checkout')).map((c) => c.body)).toEqual([{ providerId: 'vietqr_direct' }]);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/Block B1|12\.03|Gọi trước/);
  });

  it('explains a stall that closed before the order, and runs one submission at a time', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => clock });
    signedIn();
    await addLunchDish(user, mock);
    // Hold the details request open, so a second click lands while the first submission runs.
    let release;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    const intercept = async (u) => (u.pathname.endsWith('/fulfillment') ? held.then(() => undefined) : undefined);
    const { calls } = renderAt('/checkout', { mock, intercept });
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'A');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '1');
    await user.click(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    clock = new Date('2026-11-23T14:30:00+07:00');
    const submitButton = screen.getByRole('button', { name: 'Đặt hàng' });
    await user.click(submitButton);
    await user.click(submitButton);
    expect(screen.getByRole('button', { name: 'Đang đặt hàng…' }).disabled).toBe(true);
    release();
    expect(await screen.findByText('Gian hàng chưa mở bán')).toBeTruthy();
    expect(calls.filter((c) => c.path.endsWith('/fulfillment'))).toHaveLength(1);
    expect(useCartStore.getState().entryFor('stl_mock_lunch')).not.toBeNull();
  });

  // ADR-031 (wallet credit): the control, the net total, and the re-apply guidance after a lapsed hold.
  it('wallet credit: a signed-in buyer applies and removes credit and sees the net total; a guest has no control', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => clock });
    signedIn();
    await addLunchDish(user, mock);
    const { calls, unmount } = renderAt('/checkout', { mock });
    const field = await screen.findByRole('textbox', { name: 'Dùng số dư ví (đồng)' });
    expect(field.value).toBe('45000'); // the suggestion: the payable total (one dish), below the 200.000 balance
    expect((await screen.findByTestId('wallet-balance')).textContent).toMatch(/200\.000/);
    await user.clear(field);
    await user.type(field, '20000');
    await user.click(within(screen.getByRole('group', { name: 'Số dư ví' })).getByRole('button', { name: 'Áp dụng' }));
    expect(await screen.findByText(/Số dư ví -20\.000/)).toBeTruthy();
    expect(screen.getByText(/Cần thanh toán/)).toBeTruthy();
    expect(calls.find((c) => c.path.endsWith('/wallet-credit')).body).toEqual({ amount: 20000 });
    await user.click(screen.getByRole('button', { name: 'Bỏ số dư' }));
    await waitFor(() => expect(screen.queryByText(/Số dư ví -/)).toBeNull());
    await user.clear(screen.getByRole('textbox', { name: 'Dùng số dư ví (đồng)' }));
    await user.type(screen.getByRole('textbox', { name: 'Dùng số dư ví (đồng)' }), '999999');
    await user.click(within(screen.getByRole('group', { name: 'Số dư ví' })).getByRole('button', { name: 'Áp dụng' }));
    expect(await screen.findByText(/Số tiền vượt quá số cần thanh toán/)).toBeTruthy();
    unmount();

    useSessionStore.getState().signOut();
    renderAt('/checkout', { mock });
    await screen.findByRole('heading', { level: 1, name: 'Đặt hàng' });
    expect(screen.queryByRole('group', { name: 'Số dư ví' })).toBeNull();
  });

  it('wallet credit: a lapsed hold at completion shows the re-apply guidance and keeps the cart', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => clock });
    signedIn();
    await addLunchDish(user, mock);
    renderAt('/checkout', { mock: refuseCompletion(mock, 'walletCreditUnavailable', 409) });
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'A');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '1');
    await user.click(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(await screen.findByText(/Hãy áp dụng lại số dư rồi đặt hàng/)).toBeTruthy();
    expect(useCartStore.getState().entryFor('stl_mock_lunch')).not.toBeNull();
  });

  it('wallet balance (ADR-031 D4, D7): the suggestion is capped by a small balance, and a failed read hides the balance but keeps the control', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => clock, walletBalance: 12000 });
    signedIn();
    await addLunchDish(user, mock);
    const view = renderAt('/checkout', { mock });
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Dùng số dư ví (đồng)' }).value).toBe('12000'));
    expect((await screen.findByTestId('wallet-balance')).textContent).toMatch(/12\.000/);
    view.unmount();

    renderAt('/checkout', { mock, intercept: (url) => (url.pathname.endsWith('/me/wallet') ? new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'INTERNAL', message: 'x' }] }), { status: 500, headers: { 'Content-Type': 'application/json' } }) : null) });
    expect((await screen.findByRole('textbox', { name: 'Dùng số dư ví (đồng)' })).value).toBe('45000');
    await waitFor(() => expect(screen.queryByTestId('wallet-balance')).toBeNull());
  });

  it('wallet credit in full: no payment step, the order is placed without a provider and shown as paid from the wallet', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => clock });
    signedIn();
    await addLunchDish(user, mock);
    const { calls } = renderAt('/checkout', { mock });
    const group = () => within(screen.getByRole('group', { name: 'Số dư ví' }));
    await screen.findByRole('textbox', { name: 'Dùng số dư ví (đồng)' });
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block A2');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '04.12');
    expect(screen.getByRole('group', { name: 'Thanh toán' })).toBeTruthy();
    await user.click(group().getByRole('button', { name: 'Áp dụng' })); // the suggestion covers the whole dish
    expect(await screen.findByTestId('full-credit')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Thanh toán' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Đặt hàng bằng số dư ví' }));
    await screen.findByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' });
    expect(await screen.findByText('Đã thanh toán bằng số dư ví')).toBeTruthy();
    const posts = calls.filter((c) => c.method === 'POST' && /\/checkout/.test(c.path)).map((c) => [c.path.replace(/^.*\/carts\/[^/]+/, ''), c.body]);
    expect(posts).toEqual([['/checkout/complete-with-credit', null]]);
  });

  it('no payment chosen: a visible message, no request; the choice survives a round trip through the cart', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => clock });
    await addLunchDish(user, mock);
    renderAt('/cart', { mock });
    await user.click(await screen.findByRole('link', { name: 'Đặt hàng' }));
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block B1');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '12.03');
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(screen.getByText('Chọn cách thanh toán.')).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    await user.click(screen.getByRole('link', { name: 'Sửa giỏ hàng' }));
    await user.click(await screen.findByRole('link', { name: 'Đặt hàng' }));
    expect((await screen.findByRole('radio', { name: 'Tiền mặt khi nhận hàng' })).checked).toBe(true);
  });
});
