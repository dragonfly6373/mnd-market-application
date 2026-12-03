import { createQueryClient, createStorefrontApiClient, useSessionStore, openCart, toClusterSummary, useCartStore, useClusterStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Cart (E02-T04, ADR-005) in the Mini App, under its basename, at 21:15 (the evening stall is selling).
const NBSP = ' ';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-23T21:15:00+07:00'));
  localStorage.clear();
  useCartStore.setState(useCartStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

afterEach(() => vi.useRealTimers());

describe('buyer-zalo-app cart', () => {
  it('adds from a stall, counts on the navigation, and shows the cart under the basename', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter(routes, { initialEntries: ['/zapps/42/stalls/stl_mock_evening'], basename: '/zapps/42' });
    const { container } = render(
      <App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: createStorefrontMockFetch() })} />,
    );
    await user.click(await screen.findByRole('button', { name: 'Thêm Cháo lòng vào giỏ' }));
    await user.click(screen.getByRole('button', { name: 'Thêm Cháo lòng vào giỏ' }));
    const cartLink = await screen.findByRole('link', { name: /^Giỏ hàng\s?2\s?món$/ });
    expect(cartLink.getAttribute('href')).toBe('/zapps/42/cart');

    await user.click(cartLink);
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Món trong giỏ' })).getAllByRole('listitem')).toHaveLength(1));
    expect(router.state.location.pathname).toBe('/zapps/42/cart');
    expect(screen.getByText('Tổng cộng').nextSibling.textContent).toBe(`70.000${NBSP}₫`);
    expect(screen.getByRole('link', { name: 'Ăn Vặt Bé Na' }).getAttribute('href')).toBe('/zapps/42/stalls/stl_mock_evening');
    expect(await axeViolations(container)).toEqual([]);
  });
});

// E05-T03 (ADR-017 D5; the built R31 shape on the cart mock): a held slot on the cart page, "Chọn lại giờ", and a refused change.
describe('buyer-zalo-app cart with a held slot (E05-T03)', () => {
  async function holdSlot(mock, quantity = 2, slotId = 'slot_mock_2') {
    useSessionStore.getState().signIn('id-token-1');
    useSessionStore.getState().setCustomerId('cus_1');
    const seed = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: mock });
    const entry = await openCart(seed, { stall: { id: 'stl_mock_lunch', storeId: 'st_mock_lunch' }, cluster: { salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' } });
    await seed.post(`/carts/${entry.cartId}/line-items`, { variantId: 'var_mock_court_hour', quantity, slotId });
  }
  function open(mock) {
    const router = createMemoryRouter(routes, { initialEntries: ['/zapps/42/cart'], basename: '/zapps/42' });
    render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: mock })} />);
    return router;
  }

  it('shows the slot, the hold expiry and the backend total', async () => {
    vi.setSystemTime(new Date('2026-11-23T12:30:00+07:00'));
    useSessionStore.setState(useSessionStore.getInitialState(), true);
    const mock = createStorefrontMockFetch();
    await holdSlot(mock);
    open(mock);
    const list = await screen.findByRole('list', { name: 'Món trong giỏ' });
    expect(within(list).getByRole('heading', { level: 3 }).textContent).toBe('Sân cầu lông');
    expect(list.querySelector('.cart-line__booking').textContent).toMatch(/17:00–18:00|\d{2}:\d{2}–\d{2}:\d{2}/);
    expect(list.querySelector('.cart-line__hold').textContent).toBe('Giữ chỗ đến 12:45');
    expect(screen.getByText('Tổng cộng').nextSibling.textContent).toBe(`300.000${NBSP}₫`);
  });

  it('a quantity above the slot is refused with the booking words and the line is kept', async () => {
    const user = userEvent.setup();
    vi.setSystemTime(new Date('2026-11-23T12:30:00+07:00'));
    useSessionStore.setState(useSessionStore.getInitialState(), true);
    const mock = createStorefrontMockFetch();
    await holdSlot(mock);
    open(mock);
    await user.click(await screen.findByRole('button', { name: 'Tăng số lượng Sân cầu lông (1 giờ)' }));
    expect(await screen.findByText('Giờ này đã hết chỗ, vui lòng chọn giờ khác.')).toBeTruthy();
    expect(document.querySelector('.stepper__value').textContent).toBe('2');
  });

  it('"Chọn lại giờ" releases the hold and opens the stall page', async () => {
    const user = userEvent.setup();
    vi.setSystemTime(new Date('2026-11-23T12:30:00+07:00'));
    useSessionStore.setState(useSessionStore.getInitialState(), true);
    const mock = createStorefrontMockFetch();
    await holdSlot(mock);
    const router = open(mock);
    await user.click(await screen.findByRole('button', { name: 'Chọn lại giờ' }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/\/stalls\/stl_mock_lunch$/));
    const entry = useCartStore.getState().entryFor('stl_mock_lunch');
    const after = await createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: mock }).get(`/carts/${entry.cartId}`, { headers: { Authorization: 'Bearer id-token-1' } });
    expect(after.data.items).toHaveLength(0);
  });
});

// E08-T02 (ADR-025 D4, user decision 2026-12-03 (decision 24), M1 = M-A): one card per stall, own checkout, summed header count.
describe('buyer-zalo-app carts of several stalls (E08-T02)', () => {
  it('lists a card per stall, counts both in the header, and a card\'s checkout makes its stall current', async () => {
    useSessionStore.setState(useSessionStore.getInitialState(), true);
    const mock = createStorefrontMockFetch();
    const seed = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: mock });
    const cluster = { salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
    const dessert = await openCart(seed, { stall: { id: 'stl_mock_dessert', storeId: 'st_mock_dessert' }, cluster });
    await seed.post(`/carts/${dessert.cartId}/line-items`, { variantId: 'var_mock_25_1', quantity: 2 }, { headers: { 'X-Cart-Token': dessert.guestToken } });
    const evening = await openCart(seed, { stall: { id: 'stl_mock_evening', storeId: 'st_mock_evening' }, cluster });
    await seed.post(`/carts/${evening.cartId}/line-items`, { variantId: 'var_mock_12_1', quantity: 1 }, { headers: { 'X-Cart-Token': evening.guestToken } });
    const user = userEvent.setup();
    const router = createMemoryRouter(routes, { initialEntries: ['/zapps/42/cart'], basename: '/zapps/42' });
    render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: mock })} />);

    const dessertCard = await screen.findByRole('region', { name: 'Chè Cô Tư' });
    const eveningCard = await screen.findByRole('region', { name: 'Ăn Vặt Bé Na' });
    await waitFor(() => expect(within(dessertCard).getByText('Tạm tính')).toBeTruthy());
    await waitFor(() => expect(within(eveningCard).getByText('Tạm tính')).toBeTruthy());
    expect(await screen.findByRole('link', { name: /^Giỏ hàng\s?3\s?món$/ })).toBeTruthy();
    await user.click(within(eveningCard).getByRole('link', { name: 'Đặt hàng' }));
    expect(useCartStore.getState().currentStallId).toBe('stl_mock_evening');
    await waitFor(() => expect(router.state.location.pathname).toBe('/zapps/42/checkout'));
  });
});

describe('buyer-zalo-app open carts on a new device (R41, ADR-027)', () => {
  it('restores the signed-in buyer\'s cart from the backend list: a card for its stall and the sum in the header', async () => {
    vi.setSystemTime(new Date('2026-11-23T12:30:00+07:00'));
    useSessionStore.getState().signIn('id-token-1');
    useSessionStore.getState().setCustomerId('cus_1');
    const mock = createStorefrontMockFetch();
    const seed = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: mock });
    const entry = await openCart(seed, { stall: { id: 'stl_mock_lunch', storeId: 'st_mock_lunch' }, cluster: { salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' } });
    await seed.post(`/carts/${entry.cartId}/line-items`, { variantId: 'var_mock_06_2', quantity: 2 });
    // The device holds no pointer: the backend list is the only way back to the cart.
    useCartStore.setState(useCartStore.getInitialState(), true);
    const router = createMemoryRouter(routes, { initialEntries: ['/zapps/42/cart'], basename: '/zapps/42' });
    render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: mock })} />);
    expect(await screen.findByRole('region', { name: 'Cơm Nhà Lan' })).toBeTruthy();
    expect(await screen.findByRole('link', { name: /^Giỏ hàng\s?2\s?món$/ })).toBeTruthy();
    expect(useCartStore.getState().entryFor('stl_mock_lunch')).toEqual({ cartId: entry.cartId, guestToken: null });
  });
});
