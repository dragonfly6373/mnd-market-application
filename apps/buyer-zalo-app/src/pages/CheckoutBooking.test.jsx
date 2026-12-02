import { createQueryClient, createStorefrontApiClient, openCart, toClusterSummary, useCartStore, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Checkout of a cart that holds a slot (E05-T04; ADR-017 D6, D9) against the cart mock of the built R31 and R34 shapes (backend E07-T25, E07-T26): prepaid only,
// the cash refusal if the backend sends it anyway, and a lapsed hold. 12:30: the lunch stall is open.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const zalo = () => ({ getAccessToken: vi.fn(async () => 'zat_lan'), getPhoneToken: vi.fn(async () => 'pht_900000123'), saveImage: vi.fn(async () => {}) });

async function holdSlot(mock) {
  useSessionStore.getState().signIn('id-token-1');
  useSessionStore.getState().setCustomerId('cus_1');
  const seed = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: mock });
  const entry = await openCart(seed, { stall: { id: 'stl_mock_lunch', storeId: 'st_mock_lunch' }, cluster: { salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' } });
  await seed.post(`/carts/${entry.cartId}/line-items`, { variantId: 'var_mock_court_hour', quantity: 2, slotId: 'slot_mock_2' });
}

function renderCheckout(mock, { offerCash = false } = {}) {
  // `offerCash` models a read that still lists cash for a booking cart (before backend ADR-077): only the refusal tells.
  const fetchImpl = vi.fn(async (url, init) => {
    const response = await mock(url, init);
    if (!offerCash || (init?.method ?? 'GET') !== 'GET' || !/\/carts\/[^/]+$/.test(new URL(String(url), 'http://x').pathname)) return response;
    const json = await response.json();
    json.data.paymentMethods = ['cod', 'vietqr_direct'];
    return new Response(JSON.stringify(json), { status: response.status, headers: { 'Content-Type': 'application/json' } });
  });
  const router = createMemoryRouter(routes, { initialEntries: ['/zapps/42/checkout'], basename: '/zapps/42' });
  render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zalo()} />);
  return router;
}

async function fillDelivery(user) {
  await user.click(await screen.findByRole('radio', { name: /Giao tận nơi/ }));
  await user.type(screen.getByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block B1');
  await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '12.03');
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(LUNCH);
  localStorage.clear();
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('buyer-zalo-app checkout of a booking cart (E05-T04)', () => {
  it('offers VietQR only (the built read omits cash) and places the order', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch();
    await holdSlot(mock);
    const router = renderCheckout(mock);
    await fillDelivery(user);
    expect(screen.getByRole('radio', { name: /Chuyển khoản VietQR/ })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /Tiền mặt/ })).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Chuyển khoản VietQR/ }));
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/\/orders\/order_mock_\d+\/payment$/));
  });

  it('cash refused by the backend (`bookingPrepaidOnly`): says so and drops cash from the choices', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch();
    await holdSlot(mock);
    renderCheckout(mock, { offerCash: true });
    await fillDelivery(user);
    expect(screen.getAllByRole('radio', { name: /Tiền mặt|Thanh toán khi nhận|Chuyển khoản/ }).length).toBe(2);
    await user.click(screen.getByRole('radio', { name: /Tiền mặt|Thanh toán khi nhận/ }));
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Đặt giờ chỉ thanh toán trước, không thanh toán khi nhận.');
    expect(screen.queryByRole('radio', { name: /Tiền mặt|Thanh toán khi nhận/ })).toBeNull();
    expect(screen.getByRole('radio', { name: /Chuyển khoản VietQR/ })).toBeTruthy();
  });

  it('a lapsed hold: says so and links back to the cart, with the cart kept', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch();
    await holdSlot(mock);
    renderCheckout(mock);
    await fillDelivery(user);
    await user.click(screen.getByRole('radio', { name: /Chuyển khoản VietQR/ }));
    vi.setSystemTime(new Date(LUNCH.getTime() + 16 * 60 * 1000));
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Giữ chỗ đã hết hạn, vui lòng chọn lại giờ.');
    expect(within(alert).getByRole('link', { name: 'Về giỏ hàng để chọn lại giờ' }).getAttribute('href')).toMatch(/\/cart$/);
    expect(useCartStore.getState().entryFor('stl_mock_lunch')).not.toBeNull();
  });
});
