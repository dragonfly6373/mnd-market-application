import { createQueryClient, createStorefrontApiClient, toClusterSummary, useCartStore, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Checkout and payment in the Mini App (E02-T09; ADR-006, ADR-007, ADR-011, ADR-012 D1) against the mock: built
// prepare and completion; provisional R12 details, E07-T19 rules, R13 instructions, and the Zalo sign-in
// (backend E02-T25). 12:30: the lunch stall (delivery only) is open. Unlike the web, sign-in never leaves the app.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');

function zaloBinding() {
  return { getAccessToken: vi.fn(async () => 'zat_lan'), getPhoneToken: vi.fn(async () => 'pht_900000123'), saveImage: vi.fn(async () => {}) };
}

function renderAt(path, { mock = createStorefrontMockFetch({ now: () => LUNCH }), zalo = zaloBinding() } = {}) {
  const calls = [];
  const fetchImpl = vi.fn(async (url, init) => {
    calls.push({ method: init.method ?? 'GET', path: new URL(String(url), 'http://x').pathname, body: init.body ? JSON.parse(init.body) : null });
    return mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [`/zapps/42${path}`], basename: '/zapps/42' });
  const view = render(
    <App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zalo} />,
  );
  return { ...view, router, calls, zalo };
}

const refuseCompletion = (mock, reason, status) => async (url, init) =>
  String(url).endsWith('/checkout/complete')
    ? new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'DOMAIN_CONFLICT', message: 'x', reason }] }), { status, headers: { 'Content-Type': 'application/json' } })
    : mock(url, init);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(LUNCH);
  localStorage.clear();
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

afterEach(() => vi.useRealTimers());

describe('buyer-zalo-app checkout (E02-T09)', () => {
  it.each([
    ['surveyRewardBoundToAnotherCustomer', /đã gắn với một tài khoản khác/, 'Về giỏ hàng để bỏ mã', '/zapps/42/cart'],
    ['surveyRewardNeedsAccount', /chỉ dùng được khi đã đăng nhập/, 'Đăng nhập', '/zapps/42/sign-in'],
  ])('a survey reward refusal at placement (%s) shows its copy and the way on', async (reason, copy, linkName, target) => {
    const user = userEvent.setup();
    const base = createStorefrontMockFetch({ now: () => LUNCH });
    const { router } = renderAt('/stalls/stl_mock_lunch', { mock: refuseCompletion(base, reason, 409) });
    await user.click(await screen.findByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }));
    await user.click(await screen.findByRole('link', { name: /^Giỏ hàng/ }));
    await user.click(await screen.findByRole('link', { name: 'Đặt hàng' }));
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block B1');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '12.03');
    await user.click(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    useSessionStore.getState().signIn('id-token-1');
    useSessionStore.getState().setCustomerId('cus_1');
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(await screen.findByText(copy)).toBeTruthy();
    await user.click(screen.getByRole('link', { name: linkName }));
    await waitFor(() => expect(router.state.location.pathname).toBe(target));
  });


  it('a stall with a delivery fee: the first placement stops on the unseen fee, then the order is placed with the server total (ADR-032)', async () => {
    const user = userEvent.setup();
    const DESSERT = new Date('2026-11-23T16:00:00+07:00');
    vi.setSystemTime(DESSERT);
    const mock = createStorefrontMockFetch({ now: () => DESSERT });
    useSessionStore.getState().signIn('id-token-1');
    useSessionStore.getState().setCustomerId('cus_1');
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

  it('as a guest: "Đặt hàng" → sign in with Zalo on 403 → back on the filled form → one order → VietQR instructions', async () => {
    const user = userEvent.setup();
    const { router, calls, container, zalo } = renderAt('/stalls/stl_mock_lunch');
    await user.click(await screen.findByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }));
    await user.click(await screen.findByRole('link', { name: /^Giỏ hàng/ }));
    await user.click(await screen.findByRole('link', { name: 'Đặt hàng' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Đặt hàng' })).toBeTruthy();
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block B1');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '12.03');
    await user.click(screen.getByRole('radio', { name: 'Chuyển khoản VietQR' }));
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));

    // 403 signInRequired: the Mini App's own sign-in page, with the way back.
    expect(await screen.findByText('Đăng nhập để đặt món. Giỏ hàng và thông tin nhận món của bạn được giữ lại.')).toBeTruthy();
    expect(router.state.location).toMatchObject({ pathname: '/zapps/42/sign-in', search: '?returnTo=%2Fcheckout%3Fpayment%3Dvietqr_direct' });
    await user.click(screen.getByRole('button', { name: 'Tiếp tục với Zalo' }));

    // Signed in, the guest cart claimed, and the form filled again from the backend cart; nothing submitted.
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Block hoặc toà nhà' }).value).toBe('Block B1'));
    await waitFor(() => expect(useCartStore.getState().entryFor('stl_mock_lunch')?.guestToken).toBeNull());
    expect(screen.getByRole('textbox', { name: 'Số căn hộ' }).value).toBe('12.03');
    expect(screen.getByRole('radio', { name: 'Chuyển khoản VietQR' }).checked).toBe(true);
    expect(zalo.getPhoneToken).toHaveBeenCalledOnce();
    expect(calls.filter((c) => c.path.endsWith('/checkout/complete'))).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeTruthy();
    expect(await screen.findByRole('img', { name: /^Mã VietQR chuyển khoản/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Lưu ảnh mã QR' })).toBeTruthy();
    // The order detail (E02-T29) is one tap away.
    expect(screen.getByRole('link', { name: /Xem chi tiết đơn hàng/ }).getAttribute('href')).toMatch(/^\/zapps\/42\/orders\/order_mock_\d+$/);
    expect(router.state.location.pathname).toMatch(/^\/zapps\/42\/orders\/order_mock_\d+\/payment$/);
    expect(calls.filter((c) => c.path.endsWith('/checkout') && c.method === 'POST').map((c) => c.body)).toEqual([{ providerId: 'vietqr_direct' }, { providerId: 'vietqr_direct' }]);
    expect(calls.filter((c) => c.path.endsWith('/checkout/complete'))).toHaveLength(1);
    // The address is not kept on the device; only the device token, cluster and carts are.
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/Block B1|12\.03/);
  });

  it('cash: the order shows cash instructions', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('ses_test');
    useSessionStore.getState().setCustomerId('cus_1');
    renderAt('/stalls/stl_mock_lunch');
    await user.click(await screen.findByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }));
    await user.click(await screen.findByRole('link', { name: /^Giỏ hàng/ }));
    await user.click(await screen.findByRole('link', { name: 'Đặt hàng' }));
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block B1');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '12.03');
    await user.click(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeTruthy();
    expect(await screen.findByText(/tiền mặt/i)).toBeTruthy();
  });

  it('offers only the cart’s payment methods (ADR-011)', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('ses_test');
    useSessionStore.getState().setCustomerId('cus_1');
    renderAt('/stalls/stl_mock_lunch', { mock: createStorefrontMockFetch({ now: () => LUNCH, paymentMethods: [] }) });
    await user.click(await screen.findByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }));
    await user.click(await screen.findByRole('link', { name: /^Giỏ hàng/ }));
    await user.click(await screen.findByRole('link', { name: 'Đặt hàng' }));
    expect(await screen.findByText('Gian hàng chưa nhận thanh toán lúc này. Vui lòng quay lại sau.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Đặt hàng' }).disabled).toBe(true);
  });

  // ADR-031 (wallet credit): a signed-in buyer's cart in the Mini App.
  const toCheckout = async (user, mock) => {
    useSessionStore.getState().signIn('id-token-1');
    useSessionStore.getState().setCustomerId('cus_1');
    const view = renderAt('/stalls/stl_mock_lunch', { mock });
    await user.click(await screen.findByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }));
    await user.click(await screen.findByRole('link', { name: /^Giỏ hàng/ }));
    await user.click(await screen.findByRole('link', { name: 'Đặt hàng' }));
    await screen.findByRole('heading', { level: 1, name: 'Đặt hàng' });
    return view;
  };

  it('wallet credit: a signed-in buyer applies and removes credit and sees the net total', async () => {
    const user = userEvent.setup();
    const { calls } = await toCheckout(user, createStorefrontMockFetch({ now: () => LUNCH }));
    const group = () => within(screen.getByRole('group', { name: 'Số dư ví' }));
    const field = await screen.findByRole('textbox', { name: 'Dùng số dư ví (đồng)' });
    expect(field.value).toBe('45000');
    expect((await screen.findByTestId('wallet-balance')).textContent).toMatch(/200\.000/);
    await user.clear(field);
    await user.type(field, '20000');
    await user.click(group().getByRole('button', { name: 'Áp dụng' }));
    expect(await screen.findByText(/Số dư ví -20\.000/)).toBeTruthy();
    expect(screen.getByText(/Cần thanh toán/)).toBeTruthy();
    expect(calls.find((c) => c.path.endsWith('/wallet-credit')).body).toEqual({ amount: 20000 });
    await user.click(group().getByRole('button', { name: 'Bỏ số dư' }));
    await waitFor(() => expect(screen.queryByText(/Số dư ví -/)).toBeNull());
    await user.clear(screen.getByRole('textbox', { name: 'Dùng số dư ví (đồng)' }));
    await user.type(screen.getByRole('textbox', { name: 'Dùng số dư ví (đồng)' }), '999999');
    await user.click(group().getByRole('button', { name: 'Áp dụng' }));
    expect(await screen.findByText(/Số tiền vượt quá số cần thanh toán/)).toBeTruthy();
  });

  it('wallet credit: a guest has no control', async () => {
    const user = userEvent.setup();
    renderAt('/stalls/stl_mock_lunch');
    await user.click(await screen.findByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }));
    await user.click(await screen.findByRole('link', { name: /^Giỏ hàng/ }));
    await user.click(await screen.findByRole('link', { name: 'Đặt hàng' }));
    await screen.findByRole('heading', { level: 1, name: 'Đặt hàng' });
    expect(screen.queryByRole('group', { name: 'Số dư ví' })).toBeNull();
  });

  it('wallet credit: a lapsed hold at completion shows the re-apply guidance and keeps the cart', async () => {
    const user = userEvent.setup();
    await toCheckout(user, refuseCompletion(createStorefrontMockFetch({ now: () => LUNCH }), 'walletCreditUnavailable', 409));
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block B1');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '12.03');
    await user.click(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(await screen.findByText(/Hãy áp dụng lại số dư rồi đặt hàng/)).toBeTruthy();
    expect(useCartStore.getState().entryFor('stl_mock_lunch')).not.toBeNull();
  });

  it('wallet credit in full: no payment step, the order is placed without a provider and shown as paid from the wallet', async () => {
    const user = userEvent.setup();
    const { calls } = await toCheckout(user, createStorefrontMockFetch({ now: () => LUNCH }));
    const group = () => within(screen.getByRole('group', { name: 'Số dư ví' }));
    await screen.findByRole('textbox', { name: 'Dùng số dư ví (đồng)' });
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block A2');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '04.12');
    expect(screen.getByRole('group', { name: 'Thanh toán' })).toBeTruthy();
    await user.click(group().getByRole('button', { name: 'Áp dụng' })); // the suggestion covers the whole dish
    expect(await screen.findByTestId('full-credit')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Thanh toán' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Đặt hàng bằng số dư ví' }));
    expect(await screen.findByText('Đã thanh toán bằng số dư ví')).toBeTruthy();
    const posts = calls.filter((c) => c.method === 'POST' && /\/checkout/.test(c.path)).map((c) => [c.path.replace(/^.*\/carts\/[^/]+/, ''), c.body]);
    expect(posts).toEqual([['/checkout/complete-with-credit', null]]);
  });

  it('no payment chosen: a visible message, no request; the choice survives a round trip through the cart', async () => {
    const user = userEvent.setup();
    renderAt('/stalls/stl_mock_lunch');
    await user.click(await screen.findByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }));
    await user.click(await screen.findByRole('link', { name: /^Giỏ hàng/ }));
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
