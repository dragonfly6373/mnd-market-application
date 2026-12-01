import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorKind } from '@mnd-market/api-client';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { createStorefrontMockFetch } from '../mocks/index.js';
import { useCartStore } from '../stores/cart-store.js';
import { useSessionStore } from '../stores/session-store.js';
import { ApiRequestError } from '@mnd-market/api-client';
import { StallNotOperatingError, addToStallCart, claimGuestCarts, fetchCart, isStallNotOperating, openCart, removeLine, setLineQuantity, toCart } from './carts.js';

// ADR-005 against the cart mock (built routes and read, plus the provisional ADR-058 details and E07-T19 rule), at 12:30.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const CLUSTER = { id: 'cl_mock_ehome3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const LUNCH_STALL = { id: 'stl_mock_lunch', storeId: 'st_mock_lunch', name: 'Cơm Nhà Lan' };
const MORNING_STALL = { id: 'stl_mock_morning', storeId: 'st_mock_morning', name: 'Bếp Cô Ba' };

function client(now = () => LUNCH) {
  const mock = createStorefrontMockFetch({ now });
  const fetchImpl = vi.fn(mock);
  const requests = () => fetchImpl.mock.calls.map(([url, init]) => ({ url: String(url), method: init.method ?? 'GET', token: init.headers.get('X-Cart-Token'), auth: init.headers.get('Authorization'), body: init.body ? JSON.parse(init.body) : null }));
  return { apiClient: createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl }), requests, fetchImpl };
}

beforeEach(() => {
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

describe('guest cart (ADR-005 D1, D2, D3)', () => {
  it('is created in the cluster channel and region for the stall store, keeps its token, and reads lines and totals from the backend', async () => {
    const { apiClient, requests } = client();
    await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_06_2' });
    await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_07_1', quantity: 2 });
    const entry = useCartStore.getState().entryFor(LUNCH_STALL.id);
    expect(entry).toEqual({ cartId: 'cart_mock_1', guestToken: expect.stringMatching(/^tok_mock_1_/) });
    expect(useCartStore.getState().currentStallId).toBe(LUNCH_STALL.id);

    const cart = await fetchCart(apiClient, entry);
    expect(cart.items.map((i) => [i.title, i.variantTitle, i.quantity, i.unitPrice])).toEqual([
      ['Cơm tấm sườn bì chả', 'Phần đặc biệt', 1, 55000],
      ['Cơm gà xối mỡ', '', 2, 45000],
    ]);
    // Backend ADR-058 D4: a stall cart's totals wait for its fulfillment details.
    expect(cart).toMatchObject({ lineCount: 3, totals: { subtotal: 145000, total: 145000, complete: false, incompleteReasons: ['fulfillment_missing'] } });

    const calls = requests();
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/api/carts/guest', body: { storeId: 'st_mock_lunch', regionId: 'reg_mock_vn', salesChannelId: 'sc_mock_ehome3' }, token: null });
    expect(calls.slice(1).every((c) => c.token === entry.guestToken)).toBe(true);
    // The client never sends a price, and the token never appears in a URL.
    expect(calls.filter((c) => c.url.endsWith('/line-items')).map((c) => c.body)).toEqual([{ variantId: 'var_mock_06_2', quantity: 1 }, { variantId: 'var_mock_07_1', quantity: 2 }]);
    expect(calls.some((c) => c.url.includes(entry.guestToken))).toBe(false);
  });

  it('changes and removes lines, and the next read shows the backend amounts', async () => {
    const { apiClient } = client();
    await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_10_1' });
    const entry = useCartStore.getState().entryFor(LUNCH_STALL.id);
    const [line] = (await fetchCart(apiClient, entry)).items;
    await setLineQuantity(apiClient, entry, line.id, 3);
    expect((await fetchCart(apiClient, entry)).totals.total).toBe(150000);
    await removeLine(apiClient, entry, line.id);
    expect(await fetchCart(apiClient, entry)).toMatchObject({ items: [], lineCount: 0, totals: { total: 0, complete: false, incompleteReasons: ['empty_cart'] } });
  });

  it('replaces a cart it can no longer use, once', async () => {
    const { apiClient } = client();
    useCartStore.getState().setCart(LUNCH_STALL.id, 'cart_gone', 'tok_stale');
    await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_06_1' });
    expect(useCartStore.getState().entryFor(LUNCH_STALL.id)).toMatchObject({ cartId: 'cart_mock_1' });
  });

  it('tells a closed stall from the built 409 by reading the stall, and keeps the cart (E07-T19; our R21, provisional)', async () => {
    const { apiClient, requests } = client();
    const error = await addToStallCart(apiClient, { stall: MORNING_STALL, cluster: CLUSTER, variantId: 'var_mock_01_1' }).catch((e) => e);
    expect(error).toBeInstanceOf(StallNotOperatingError);
    expect(error).toMatchObject({ kind: ErrorKind.CONFLICT });
    // The built refusal is a generic DOMAIN_CONFLICT; the profile says the stall is not operating at 12:30.
    expect(error.cause.hasCode('DOMAIN_CONFLICT')).toBe(true);
    expect(isStallNotOperating(error)).toBe(true);
    expect(requests().map((c) => `${c.method} ${c.url}`).slice(-2)).toEqual(['POST /api/carts/cart_mock_1/line-items', 'GET /api/local-market/stalls/stl_mock_morning']);
    expect(useCartStore.getState().entryFor(MORNING_STALL.id)).toMatchObject({ cartId: 'cart_mock_1' });
  });

  it('refuses a quantity increase once the stall closes, read by its store (E07-T19; our R21, provisional)', async () => {
    let now = LUNCH;
    const { apiClient } = client(() => now);
    await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_07_1' });
    const entry = useCartStore.getState().entryFor(LUNCH_STALL.id);
    const [line] = (await fetchCart(apiClient, entry)).items;
    now = new Date('2026-11-23T14:30:00+07:00');
    const error = await setLineQuantity(apiClient, entry, line.id, 2).catch((e) => e);
    expect(isStallNotOperating(error)).toBe(true);
  });

  it('keeps a 409 that names its reason (R21) or that the open stall does not explain', async () => {
    const named = new ApiRequestError({ status: 409, errors: [{ code: 'DOMAIN_CONFLICT', message: 'x', reason: 'stallNotOperating' }] });
    expect(isStallNotOperating(named)).toBe(true);
    // A completed cart at 12:30: the lunch stall is open, so the error stays the backend's.
    const mock = createStorefrontMockFetch({ now: () => LUNCH });
    const conflict = () => new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'DOMAIN_CONFLICT', message: 'Completed carts cannot be changed' }] }), { status: 409, headers: { 'Content-Type': 'application/json' } });
    const apiClient = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: async (url, init) => (String(url).endsWith('/line-items') ? conflict() : mock(url, init)) });
    const error = await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_07_1' }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(isStallNotOperating(error)).toBe(false);
  });
});

describe('customer cart and the claim (ADR-005 D1, D5)', () => {
  const signIn = (customerId = 'cus_1') => {
    useSessionStore.getState().signIn('id-token-1');
    useSessionStore.getState().setCustomerId(customerId);
  };

  it('signed in: the current cart for the store, else a new one, with the session and no token', async () => {
    const { apiClient, requests } = client();
    signIn();
    await openCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER });
    expect(useCartStore.getState().entryFor(LUNCH_STALL.id)).toEqual({ cartId: 'cart_mock_1', guestToken: null });
    useCartStore.getState().forgetCart(LUNCH_STALL.id);
    await openCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER });
    expect(useCartStore.getState().entryFor(LUNCH_STALL.id).cartId).toBe('cart_mock_1');
    expect(requests().map((c) => `${c.method} ${c.url.split('?')[0]}`)).toEqual(['GET /api/carts/current', 'POST /api/carts', 'GET /api/carts/current']);
    expect(requests().every((c) => c.auth === 'Bearer id-token-1')).toBe(true);
  });

  it('claims guest carts at sign-in: converts one, merges another, forgets a refused one, keeps a failed one', async () => {
    const { apiClient, fetchImpl } = client(() => new Date('2026-11-23T10:15:00+07:00'));
    // Signed in earlier: the buyer already has a customer cart at the morning stall (open with lunch at 10:15).
    signIn();
    await addToStallCart(apiClient, { stall: MORNING_STALL, cluster: CLUSTER, variantId: 'var_mock_02_1' });
    const customerCart = useCartStore.getState().cartIdFor(MORNING_STALL.id);
    useSessionStore.getState().signOut();
    useCartStore.setState(useCartStore.getInitialState(), true);
    // As a guest: a cart at the morning stall (to be merged) and one at the lunch stall (to be converted).
    await addToStallCart(apiClient, { stall: MORNING_STALL, cluster: CLUSTER, variantId: 'var_mock_02_1', quantity: 2 });
    await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_07_1' });
    const lunchGuest = useCartStore.getState().cartIdFor(LUNCH_STALL.id);
    useCartStore.getState().setCart('stl_refused', 'cart_unknown', 'tok_refused');

    // Details on both morning carts: the guest's, typed just before sign-in, win the merge (backend ADR-058 D10).
    await apiClient.put(`/carts/${useCartStore.getState().cartIdFor(MORNING_STALL.id)}/fulfillment`, { mode: 'PICKUP', note: 'Lấy lúc 7 giờ' }, { headers: { 'X-Cart-Token': useCartStore.getState().entryFor(MORNING_STALL.id).guestToken } });

    signIn();
    await apiClient.put(`/carts/${customerCart}/fulfillment`, { mode: 'SELF_DELIVERY', address: { block: 'Block A', unit: '01.01' } });
    expect(await claimGuestCarts(apiClient, 'cus_1')).toEqual({ claimed: 2, forgotten: 1, kept: 0 });
    const { cartsByStall } = useCartStore.getState();
    expect(cartsByStall).toEqual({ [MORNING_STALL.id]: { cartId: customerCart, guestToken: null }, [LUNCH_STALL.id]: { cartId: lunchGuest, guestToken: null } });
    const merged = await fetchCart(apiClient, cartsByStall[MORNING_STALL.id]);
    expect(merged.items.map((i) => i.quantity)).toEqual([3]);
    expect(merged.fulfillment).toEqual({ mode: 'PICKUP', address: null, note: 'Lấy lúc 7 giờ' });

    // A network failure keeps the entry, token included, for the next try.
    useCartStore.getState().setCart('stl_later', 'cart_later', 'tok_later');
    fetchImpl.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')));
    expect(await claimGuestCarts(apiClient, 'cus_1')).toEqual({ claimed: 0, forgotten: 0, kept: 1 });
    expect(useCartStore.getState().entryFor('stl_later')).toEqual({ cartId: 'cart_later', guestToken: 'tok_later' });
  });
});

// E02-T23: the documented example of Cart SAD §14 (backend E07-T21, built 2026-11-24), verbatim.
const SAD_14_EXAMPLE = {
  id: 'cart_1', customerId: null, storeId: 'st_7', regionId: 'reg_vn',
  salesChannelId: 'sc_ehome3', currencyCode: 'VND', email: null, locale: 'vi',
  completedAt: null,
  items: [
    { id: 'li_1', productId: 'prod_31', variantId: 'var_31a', title: 'Phần thường',
      productTitle: 'Cơm tấm sườn bì chả', variantTitle: 'Phần thường',
      thumbnail: 'https://…/com-tam.jpg', quantity: 2, unitPrice: 45000,
      subtotal: 90000, currencyCode: 'VND' },
  ],
  totals: { cartId: 'cart_1', currencyCode: 'VND', currencyPrecision: 0,
    merchandiseSubtotal: 90000, '…': '…', total: 90000,
    totalsComplete: false, incompleteReasons: ['fulfillment_missing'] },
  paymentMethods: ['cod', 'vietqr_direct'],
  fulfillment: null,
};
// Cart SAD §14 (ADR-056 D2): the keys of a read's line.
const SAD_14_ITEM_KEYS = ['currencyCode', 'id', 'productId', 'productTitle', 'quantity', 'subtotal', 'thumbnail', 'title', 'unitPrice', 'variantId', 'variantTitle'];

describe('the built cart read (Cart SAD §14, backend E07-T21)', () => {
  it('reads every field the client uses from the documented example', () => {
    expect(toCart(SAD_14_EXAMPLE)).toEqual({
      id: 'cart_1',
      storeId: 'st_7',
      fulfillment: null,
      paymentMethods: ['cod', 'vietqr_direct'],
      customerId: null,
      completed: false,
      items: [{ id: 'li_1', productId: 'prod_31', variantId: 'var_31a', title: 'Cơm tấm sườn bì chả', variantTitle: 'Phần thường', imageUrl: 'https://…/com-tam.jpg', quantity: 2, unitPrice: 45000 }],
      lineCount: 2,
      totals: { subtotal: 90000, total: 90000, complete: false, incompleteReasons: ['fulfillment_missing'] },
    });
  });

  it('keeps a line whose whole quantity arrives as a decimal string, and drops a fractional one', () => {
    // The backend's BigDecimal may serialize as `2` or `"2.00"`; §14 does not say which (as for amounts).
    const items = [{ ...SAD_14_EXAMPLE.items[0], quantity: '2.00' }, { ...SAD_14_EXAMPLE.items[0], id: 'li_2', quantity: '1.5' }];
    const cart = toCart({ ...SAD_14_EXAMPLE, items });
    expect(cart.items.map((i) => [i.id, i.quantity])).toEqual([['li_1', 2]]);
    expect(cart.lineCount).toBe(2);
  });

  it('the mock answers the read and the current cart with the documented shape', async () => {
    const { apiClient } = client();
    useSessionStore.getState().signIn('id-token-1');
    useSessionStore.getState().setCustomerId('cus_1');
    await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_06_2' });
    const { cartId } = useCartStore.getState().entryFor(LUNCH_STALL.id);
    const { data: read } = await apiClient.get(`/carts/${cartId}`);
    const { data: current } = await apiClient.get('/carts/current', { query: { customerId: 'cus_1', storeId: 'st_mock_lunch', regionId: 'reg_mock_vn', salesChannelId: 'sc_mock_ehome3' } });
    for (const cart of [read, current]) {
      expect(Object.keys(cart).sort()).toEqual([...Object.keys(SAD_14_EXAMPLE)].sort());
      expect(Object.keys(cart.items[0]).sort()).toEqual(SAD_14_ITEM_KEYS);
    }
    expect(current).toEqual(read);
  });
});

describe('toCart (malformed input)', () => {
  it('reads whole VND amounts only and drops malformed lines', () => {
    const cart = toCart({
      id: 'c1',
      currencyCode: 'VND',
      completedAt: null,
      items: [
        { id: 'l1', variantId: 'v1', title: 'Ly lớn', productTitle: 'A', variantTitle: 'Ly lớn', quantity: 2, unitPrice: '45000.00', currencyCode: 'VND', thumbnail: 'http://x/a.jpg' },
        { id: 'l2', variantId: 'v2', title: 'B', quantity: 0, unitPrice: 1 },
        { id: 'l3', variantId: 'v3', title: 'C', quantity: 1, unitPrice: 4.5 },
      ],
      totals: { merchandiseSubtotal: 94500, total: '94500', totalsComplete: true, incompleteReasons: ['x', 3] },
    });
    // Backend ADR-056 D2: the dish name is `productTitle`; `title` is the variant's when it has one.
    expect(cart.items.map((i) => [i.id, i.title, i.unitPrice, i.imageUrl])).toEqual([['l1', 'A', 45000, null], ['l3', 'C', null, null]]);
    expect(cart).toMatchObject({ lineCount: 3, completed: false, totals: { subtotal: 94500, total: 94500, complete: true, incompleteReasons: ['x'] } });
    expect(toCart({ id: 'c2', currencyCode: 'USD', totals: { total: 5 } }).totals.total).toBeNull();
    expect(toCart({ id: 'c3', completedAt: '2026-11-24T00:00:00Z' }).completed).toBe(true);
    expect(toCart(null)).toBeNull();
  });
});
