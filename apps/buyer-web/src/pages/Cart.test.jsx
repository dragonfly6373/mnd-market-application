import { createQueryClient, createStorefrontApiClient, openCart, toClusterSummary, useCartStore, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Cart (E02-T04, ADR-005) against the cart mock: built routes, the provisional R10 read and R11 variants.
const NBSP = ' ';
const json = (data, status = 200) => new Response(JSON.stringify({ data, meta: null, errors: [] }), { status, headers: { 'Content-Type': 'application/json' } });

function renderAt(path, { at = '2026-11-23T12:30:00+07:00', intercept, signIn, callbackUrl, mock = createStorefrontMockFetch() } = {}) {
  vi.setSystemTime(new Date(at));
  const fetchImpl = vi.fn(async (url, init) => (await intercept?.(new URL(String(url), 'http://x'), init)) ?? mock(url, init));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} signIn={signIn} callbackUrl={callbackUrl} />,
  );
  const calls = () => fetchImpl.mock.calls.map(([url, init]) => ({ url: String(url), method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : null, token: init.headers.get('X-Cart-Token') }));
  return { ...view, router, calls };
}

const lineTitles = () => within(screen.getByRole('list', { name: 'Món trong giỏ' })).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
const total = () => screen.getByText('Tổng cộng').nextSibling.textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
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

describe('buyer-web cart (ADR-005)', () => {
  it('adds from the stall as a guest, chooses a variant, and the cart page shows the backend lines and totals', async () => {
    const user = userEvent.setup();
    const { calls, router, container } = renderAt('/stalls/stl_mock_lunch');
    await user.click(await screen.findByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }));
    expect(await screen.findByText(/Đã thêm Cơm gà xối mỡ vào giỏ/)).toBeTruthy();
    expect(await screen.findByRole('link', { name: /^Giỏ hàng\s?1\s?món$/ })).toBeTruthy();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Chọn loại Cơm tấm sườn bì chả' }), 'var_mock_06_2');
    await user.click(screen.getByRole('button', { name: 'Thêm Cơm tấm sườn bì chả vào giỏ' }));
    expect(await screen.findByRole('link', { name: /^Giỏ hàng\s?2\s?món$/ })).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);

    // One guest cart for the stall, in the cluster's channel and region; the token is kept with it (D2) and
    // sent as a header only; the client never sends a price.
    const entry = useCartStore.getState().entryFor('stl_mock_lunch');
    expect(entry).toEqual({ cartId: 'cart_mock_1', guestToken: expect.stringMatching(/^tok_mock_1_/) });
    expect(calls().filter((c) => c.url === '/api/carts/guest').map((c) => c.body)).toEqual([{ storeId: 'st_mock_lunch', regionId: 'reg_mock_vn', salesChannelId: 'sc_mock_ehome3' }]);
    expect(calls().filter((c) => c.url.endsWith('/line-items')).map((c) => c.body)).toEqual([{ variantId: 'var_mock_07_1', quantity: 1 }, { variantId: 'var_mock_06_2', quantity: 1 }]);
    expect(calls().some((c) => c.url.includes(entry.guestToken))).toBe(false);

    await user.click(screen.getByRole('link', { name: 'Xem giỏ hàng' }));
    await waitFor(() => expect(lineTitles()).toEqual(['Cơm gà xối mỡ', 'Cơm tấm sườn bì chả']));
    expect(router.state.location.pathname).toBe('/cart');
    expect(screen.getByRole('link', { name: 'Cơm Nhà Lan' }).getAttribute('href')).toBe('/stalls/stl_mock_lunch');
    expect(total()).toBe(`100.000${NBSP}₫`);

    await user.click(screen.getByRole('button', { name: 'Tăng số lượng Cơm gà xối mỡ' }));
    await waitFor(() => expect(total()).toBe(`145.000${NBSP}₫`));
    await user.click(screen.getByRole('button', { name: 'Xoá Cơm tấm sườn bì chả (Phần đặc biệt) khỏi giỏ' }));
    await waitFor(() => expect(lineTitles()).toEqual(['Cơm gà xối mỡ']));
    expect(total()).toBe(`90.000${NBSP}₫`);
    await user.click(screen.getByRole('button', { name: 'Giảm số lượng Cơm gà xối mỡ' }));
    await user.click(screen.getByRole('button', { name: 'Giảm số lượng Cơm gà xối mỡ' }));
    expect(await screen.findByText('Giỏ hàng trống')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('keeps the first stall\'s cart when a product of another stall is added: no dialog, one card per stall, header count is the sum (ADR-025 D4)', async () => {
    const user = userEvent.setup();
    const at = '2026-11-23T10:15:00+07:00';
    const mock = createStorefrontMockFetch();
    const { unmount } = renderAt('/stalls/stl_mock_morning', { at, mock });
    await user.click(await screen.findByRole('button', { name: 'Thêm Xôi gà xé vào giỏ' }));
    await screen.findByRole('link', { name: /^Giỏ hàng\s?1\s?món$/ });
    const morning = useCartStore.getState().entryFor('stl_mock_morning');
    unmount();

    renderAt('/stalls/stl_mock_lunch', { at, mock });
    await user.click(await screen.findByRole('button', { name: 'Thêm Phở bò tái vào giỏ' }));
    expect(await screen.findByText(/Đã thêm Phở bò tái vào giỏ/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useCartStore.getState().entryFor('stl_mock_morning')).toEqual(morning);
    expect(useCartStore.getState()).toMatchObject({ currentStallId: 'stl_mock_lunch' });
    expect(Object.keys(useCartStore.getState().cartsByStall).sort()).toEqual(['stl_mock_lunch', 'stl_mock_morning']);
    expect(await screen.findByRole('link', { name: /^Giỏ hàng\s?2\s?món$/ })).toBeTruthy();
  });

  it('lists one card per stall with its own lines, subtotal and checkout button; a card\'s button makes its stall current', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch();
    const { unmount } = renderAt('/stalls/stl_mock_morning', { at: '2026-11-23T10:15:00+07:00', mock });
    await user.click(await screen.findByRole('button', { name: 'Thêm Xôi gà xé vào giỏ' }));
    await screen.findByRole('link', { name: /^Giỏ hàng\s?1\s?món$/ });
    unmount();
    const lunch = renderAt('/stalls/stl_mock_lunch', { at: '2026-11-23T10:15:00+07:00', mock });
    await user.click(await screen.findByRole('button', { name: 'Thêm Phở bò tái vào giỏ' }));
    await screen.findByText(/Đã thêm Phở bò tái vào giỏ/);
    await user.click(screen.getByRole('link', { name: 'Xem giỏ hàng' }));

    // The stall page is also a region named after the stall, and the router state changes before React commits the lazy
    // cart route, so a card looked up on the whole screen can be the stall page's (detached a moment later: the flake).
    // Scope every lookup to the cart page's own region, then wait until both cards have loaded their carts.
    await waitFor(() => expect(lunch.router.state.location.pathname).toBe('/cart'));
    const page = await screen.findByRole('region', { name: 'Giỏ hàng' });
    const lunchCard = await within(page).findByRole('region', { name: 'Cơm Nhà Lan' });
    const morningCard = await within(page).findByRole('region', { name: 'Bếp Cô Ba' });
    await waitFor(() => expect(within(page).getAllByText('Tạm tính')).toHaveLength(2));
    expect(within(lunchCard).getByText('Phở bò tái')).toBeTruthy();
    expect(within(morningCard).getByText('Xôi gà xé')).toBeTruthy();
    // Each card loads its own cart: wait for both before reading either (this flaked under parallel runs).
    await waitFor(() => expect(within(morningCard).getByText('Tạm tính')).toBeTruthy());
    await waitFor(() => expect(within(lunchCard).getByText('Tạm tính')).toBeTruthy());
    expect(within(lunchCard).getAllByRole('link', { name: 'Đặt hàng' })).toHaveLength(1);
    expect(within(morningCard).getAllByRole('link', { name: 'Đặt hàng' })).toHaveLength(1);
    await user.click(within(morningCard).getByRole('link', { name: 'Đặt hàng' }));
    expect(useCartStore.getState().currentStallId).toBe('stl_mock_morning');
    await waitFor(() => expect(lunch.router.state.location.pathname).toBe('/checkout'));
  });

  it('disables adding while the stall is not operating, and shows the cart’s refusal', async () => {
    const user = userEvent.setup();
    renderAt('/stalls/stl_mock_morning');
    await screen.findByText(/Gian hàng chưa mở bán lúc này/);
    const buttons = await screen.findAllByRole('button', { name: /vào giỏ$/ });
    expect(buttons).toHaveLength(5);
    expect(buttons.every((b) => b.disabled)).toBe(true);

    const closed = () => new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'stallNotOperating', message: 'closed' }] }), { status: 409, headers: { 'Content-Type': 'application/json' } });
    renderAt('/stalls/stl_mock_lunch', { intercept: (url, init) => (url.pathname.endsWith('/line-items') && init.method === 'POST' ? closed() : undefined) });
    await user.click(await screen.findByRole('button', { name: 'Thêm Phở bò tái vào giỏ' }));
    expect(await screen.findByText('Gian hàng chưa mở bán')).toBeTruthy();
  });

  it('claims the guest cart when the buyer signs in (ADR-004 D7, ADR-005 D5)', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch();
    const { unmount } = renderAt('/stalls/stl_mock_lunch', { mock });
    await user.click(await screen.findByRole('button', { name: 'Thêm Phở bò tái vào giỏ' }));
    await screen.findByRole('link', { name: /^Giỏ hàng\s?1\s?món$/ });
    const guest = useCartStore.getState().entryFor('stl_mock_lunch');
    unmount();

    // The sign-in redirect comes back to /cart: login, customer, then the claim with the stored token.
    const signIn = { available: true, start: vi.fn(), clearStale: vi.fn(), complete: vi.fn(async () => ({ idToken: 'id-token-1', returnTo: '/cart' })) };
    const intercept = (url) => {
      if (url.pathname === '/api/auth/login') return json({ state: 'AUTHENTICATED', sessionToken: null, deviceToken: null, phoneVerificationRequired: true });
      if (url.pathname === '/api/me/customer') return json({ id: 'cus_1' }, 201);
      return undefined;
    };
    const { calls } = renderAt('/auth/callback', { signIn, callbackUrl: 'http://localhost/auth/callback?code=c&state=s', intercept, mock });
    await waitFor(() => expect(useCartStore.getState().entryFor('stl_mock_lunch')).toEqual({ cartId: guest.cartId, guestToken: null }));
    await waitFor(() => expect(lineTitles()).toEqual(['Phở bò tái']));
    expect(calls().filter((c) => c.url.endsWith('/claim'))).toEqual([{ url: `/api/carts/${guest.cartId}/claim`, method: 'POST', body: { customerId: 'cus_1' }, token: guest.guestToken }]);
    // The claimed cart is read with the session, without the token.
    expect(calls().filter((c) => c.url === `/api/carts/${guest.cartId}`).at(-1).token).toBeNull();
  });
});

// E05-T03 (ADR-017 D5; the built R31 shape on the cart mock): a held slot on the cart page, "Chọn lại giờ", and a refused change.
describe('buyer-web cart with a held slot (E05-T03)', () => {
  async function holdSlot(mock, quantity = 2, slotId = 'slot_mock_2') {
    useSessionStore.getState().signIn('id-token-1');
    useSessionStore.getState().setCustomerId('cus_1');
    const seed = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: mock });
    const entry = await openCart(seed, { stall: { id: 'stl_mock_lunch', storeId: 'st_mock_lunch' }, cluster: { salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' } });
    await seed.post(`/carts/${entry.cartId}/line-items`, { variantId: 'var_mock_court_hour', quantity, slotId });
  }
  function open(mock) {
    const router = createMemoryRouter(routes, { initialEntries: ['/cart'] });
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

describe('buyer-web open carts on a new device (R41, ADR-027)', () => {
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
    const router = createMemoryRouter(routes, { initialEntries: ['/cart'],  });
    render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: mock })} />);
    expect(await screen.findByRole('region', { name: 'Cơm Nhà Lan' })).toBeTruthy();
    expect(await screen.findByRole('link', { name: /^Giỏ hàng\s?2\s?món$/ })).toBeTruthy();
    expect(useCartStore.getState().entryFor('stl_mock_lunch')).toEqual({ cartId: entry.cartId, guestToken: null });
  });
});
