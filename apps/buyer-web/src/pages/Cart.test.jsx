import { createQueryClient, createStorefrontApiClient, toClusterSummary, useCartStore, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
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

  it('asks before switching stalls: Keep and Escape change nothing; Start a new cart forgets the old one (ADR-001 D6)', async () => {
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
    const dialog = await screen.findByRole('dialog', { name: 'Giỏ hàng đang có món của Bếp Cô Ba' });
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Giữ giỏ hàng hiện tại' }));
    await user.click(within(dialog).getByRole('button', { name: 'Giữ giỏ hàng hiện tại' }));
    await user.click(screen.getByRole('button', { name: 'Thêm Phở bò tái vào giỏ' }));
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(useCartStore.getState()).toMatchObject({ currentStallId: 'stl_mock_morning', cartsByStall: { stl_mock_morning: morning } });
    expect(useCartStore.getState().entryFor('stl_mock_lunch')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Thêm Phở bò tái vào giỏ' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tạo giỏ hàng mới' }));
    expect(await screen.findByText(/Đã thêm Phở bò tái vào giỏ/)).toBeTruthy();
    expect(useCartStore.getState().entryFor('stl_mock_morning')).toBeNull();
    expect(useCartStore.getState()).toMatchObject({ currentStallId: 'stl_mock_lunch' });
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
