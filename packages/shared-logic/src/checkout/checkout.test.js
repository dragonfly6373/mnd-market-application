import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { addToStallCart, fetchCart } from '../carts/carts.js';
import { createStorefrontMockFetch } from '../mocks/index.js';
import { useCartStore } from '../stores/cart-store.js';
import { useSessionStore } from '../stores/session-store.js';
import { ApiRequestError, ErrorKind } from '@mnd-market/api-client';
import { CheckoutProblem, offeredPaymentMethods, placeOrder, toCheckoutDetails, toCheckoutProblem } from './checkout.js';

// ADR-006 and ADR-011 against the cart mock (built prepare, reset, complete with replay, and the cart read with
// its payment methods (E07-T21); provisional backend ADR-058 and E07-T19), 12:30.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const CLUSTER = { id: 'cl_mock_ehome3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const LUNCH_STALL = { id: 'stl_mock_lunch', storeId: 'st_mock_lunch', name: 'Cơm Nhà Lan' };
const DELIVERY = { mode: 'SELF_DELIVERY', address: { block: 'Block A2', unit: '04.12' }, note: 'Gọi trước khi giao' };

function client({ now = () => LUNCH, wrap, paymentMethods } = {}) {
  const mock = createStorefrontMockFetch({ now, paymentMethods });
  const fetchImpl = vi.fn(wrap ? wrap(mock) : mock);
  const calls = () => fetchImpl.mock.calls.map(([url, init]) => `${init.method ?? 'GET'} ${new URL(String(url), 'http://x').pathname}`);
  return { apiClient: createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl }), calls, fetchImpl };
}

async function signedInCartWithLine(apiClient) {
  useSessionStore.getState().signIn('id-token-1');
  useSessionStore.getState().setCustomerId('cus_1');
  await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_07_1', quantity: 2 });
  return useCartStore.getState().entryFor(LUNCH_STALL.id);
}

const DESSERT = new Date('2026-11-23T16:00:00+07:00');
const DESSERT_STALL = { id: 'stl_mock_dessert', storeId: 'st_mock_dessert', name: 'Chè Cô Tư' };

// A stall with a 10,000 VND self-delivery fee (backend ADR-093; cart mock), one 25,000 VND dish.
async function dessertCart(apiClient) {
  useSessionStore.getState().signIn('id-token-1');
  useSessionStore.getState().setCustomerId('cus_1');
  await addToStallCart(apiClient, { stall: DESSERT_STALL, cluster: CLUSTER, variantId: 'var_mock_25_1', quantity: 1 });
  return useCartStore.getState().entryFor(DESSERT_STALL.id);
}

beforeEach(() => {
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

describe('the stall delivery fee (backend ADR-093, ADR-032 D3)', () => {
  const details = { ...DELIVERY, note: '' };

  it('adds the fee to the server total once delivery is saved, and not for pickup', async () => {
    const { apiClient } = client({ now: () => DESSERT });
    const entry = await dessertCart(apiClient);
    await apiClient.put(`/carts/${entry.cartId}/fulfillment`, details);
    const delivery = await fetchCart(apiClient, entry);
    expect(delivery.fulfillment.fee).toBe(10000);
    expect(delivery.totals).toMatchObject({ subtotal: 25000, shipping: 10000, total: 35000 });
    await apiClient.put(`/carts/${entry.cartId}/fulfillment`, { mode: 'PICKUP', address: null, note: '' });
    const pickup = await fetchCart(apiClient, entry);
    expect(pickup.fulfillment.fee).toBe(0);
    expect(pickup.totals).toMatchObject({ shipping: 0, total: 25000 });
  });

  it('stops before completion when the fee was not shown, then places the order once the buyer has seen it', async () => {
    const { apiClient, calls } = client({ now: () => DESSERT });
    const entry = await dessertCart(apiClient);
    const first = await placeOrder(apiClient, { stallId: DESSERT_STALL.id, entry, details, providerId: 'cod', shown: { fee: 0, total: 25000 } });
    expect(first).toEqual({ ok: false, problem: CheckoutProblem.CART_CHANGED });
    expect(calls().some((call) => call.endsWith('/checkout/complete'))).toBe(false);
    const cart = await fetchCart(apiClient, entry);
    expect(cart.totals.total).toBe(35000);
    const second = await placeOrder(apiClient, { stallId: DESSERT_STALL.id, entry, details, providerId: 'cod', shown: { fee: cart.fulfillment.fee, total: cart.totals.total } });
    expect(second.ok).toBe(true);
  });

  it('stops when the prepared total is not the one shown (a fee or price changed)', async () => {
    const { apiClient, calls } = client({ now: () => DESSERT });
    const entry = await dessertCart(apiClient);
    await apiClient.put(`/carts/${entry.cartId}/fulfillment`, details);
    const result = await placeOrder(apiClient, { stallId: DESSERT_STALL.id, entry, details, providerId: 'cod', shown: { fee: 10000, total: 30000 } });
    expect(result).toEqual({ ok: false, problem: CheckoutProblem.CART_CHANGED });
    expect(calls().some((call) => call.endsWith('/checkout/complete'))).toBe(false);
  });

  it('does not stop a free stall or a placement without a shown total', async () => {
    const { apiClient } = client();
    const entry = await signedInCartWithLine(apiClient);
    expect((await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod', shown: { fee: 0, total: 90000 } })).ok).toBe(true);
  });
});

describe('placeOrder (ADR-006 D6, D7)', () => {
  it('saves the details on the cart, prepares with the method, completes, and forgets the cart', async () => {
    const { apiClient, calls } = client();
    const entry = await signedInCartWithLine(apiClient);
    const before = calls().length;
    expect(await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' })).toEqual({ ok: true, orderId: 'order_mock_1' });
    expect(calls().slice(before)).toEqual(['PUT /api/carts/cart_mock_1/fulfillment', 'POST /api/carts/cart_mock_1/checkout', 'POST /api/carts/cart_mock_1/checkout/complete']);
    expect(useCartStore.getState().entryFor(LUNCH_STALL.id)).toBeNull();
  });

  it('keeps the details on the backend cart, so they can be read back (R12)', async () => {
    const { apiClient } = client();
    const entry = await signedInCartWithLine(apiClient);
    await apiClient.put(`/carts/${entry.cartId}/fulfillment`, DELIVERY);
    const cart = await fetchCart(apiClient, entry);
    expect(cart.fulfillment).toEqual({ mode: 'SELF_DELIVERY', address: { block: 'Block A2', unit: '04.12' }, note: 'Gọi trước khi giao', fee: 0 });
    expect(offeredPaymentMethods(cart)).toEqual(['cod', 'vietqr_direct']);
  });

  it('offers only the cart’s payment methods, none when it lists none (ADR-011 D1)', async () => {
    const { apiClient } = client({ paymentMethods: ['vietqr_direct'] });
    const entry = await signedInCartWithLine(apiClient);
    expect(offeredPaymentMethods(await fetchCart(apiClient, entry))).toEqual(['vietqr_direct']);
    expect(offeredPaymentMethods({ paymentMethods: [] })).toEqual([]);
    expect(offeredPaymentMethods(null)).toEqual([]);
  });

  it('shows a refused payment method under its field, without a reset (ADR-011 D2; Cart SAD §14)', async () => {
    // The cart offered cash when the form was drawn; it no longer does.
    const { apiClient, calls } = client({ paymentMethods: ['vietqr_direct'] });
    const entry = await signedInCartWithLine(apiClient);
    const before = calls().length;
    expect(await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' })).toEqual({
      ok: false,
      problem: CheckoutProblem.INVALID,
      fieldErrors: { providerId: 'Gian hàng không còn nhận cách thanh toán này. Chọn cách khác.' },
    });
    // `providerNotOffered` names the refusal: no cart read, no reset (backend ADR-069).
    expect(calls().slice(before)).toEqual(['PUT /api/carts/cart_mock_1/fulfillment', 'POST /api/carts/cart_mock_1/checkout']);
    expect(useCartStore.getState().entryFor(LUNCH_STALL.id)).toEqual(entry);
  });

  it('resets once when an earlier attempt used another method', async () => {
    const { apiClient, calls } = client();
    const entry = await signedInCartWithLine(apiClient);
    await apiClient.put(`/carts/${entry.cartId}/fulfillment`, DELIVERY);
    await apiClient.post(`/carts/${entry.cartId}/checkout`, { providerId: 'cod' });
    const before = calls().length;
    expect(await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'vietqr_direct' })).toMatchObject({ ok: true });
    expect(calls().slice(before)).toEqual([
      'PUT /api/carts/cart_mock_1/fulfillment',
      'POST /api/carts/cart_mock_1/checkout',
      // `providerChanged` (backend ADR-069): a reset clears it, with no cart or stall read.
      'POST /api/carts/cart_mock_1/checkout/reset',
      'POST /api/carts/cart_mock_1/checkout',
      'POST /api/carts/cart_mock_1/checkout/complete',
    ]);
  });

  it('retries completion after a network failure with the same session, and gets one order (E07-T20 replay)', async () => {
    let dropFirstCompletion = true;
    const sessions = [];
    const wrap = (mock) => async (url, init) => {
      if (String(url).endsWith('/checkout/complete')) {
        sessions.push(JSON.parse(init.body).sessionId);
        const response = await mock(url, init);
        // The order is created, but the answer is lost on the way back.
        if (dropFirstCompletion) {
          dropFirstCompletion = false;
          throw new TypeError('Failed to fetch');
        }
        return response;
      }
      return mock(url, init);
    };
    const { apiClient } = client({ wrap });
    const entry = await signedInCartWithLine(apiClient);
    expect(await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' })).toEqual({ ok: true, orderId: 'order_mock_1' });
    expect(sessions).toHaveLength(2);
    expect(new Set(sessions).size).toBe(1);
  });

  it('reports sign-in required for a guest cart, and a closed stall, by their reason (backend ADR-069, E07-T24)', async () => {
    const { apiClient } = client();
    await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_07_1' });
    const guest = useCartStore.getState().entryFor(LUNCH_STALL.id);
    expect(await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry: guest, details: { mode: 'SELF_DELIVERY', address: { block: 'A', unit: '1' } }, providerId: 'cod' })).toEqual({ ok: false, problem: CheckoutProblem.SIGN_IN_REQUIRED });
    expect(useCartStore.getState().entryFor(LUNCH_STALL.id)).toEqual(guest);

    let now = LUNCH;
    const later = client({ now: () => now });
    const entry = await signedInCartWithLine(later.apiClient);
    now = new Date('2026-11-23T14:30:00+07:00');
    const before = later.calls().length;
    expect(await placeOrder(later.apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' })).toEqual({ ok: false, problem: CheckoutProblem.STALL_NOT_OPERATING });
    // No reset: a closed stall cannot be reset away.
    expect(later.calls().slice(before)).toEqual(['PUT /api/carts/cart_mock_1/fulfillment', 'POST /api/carts/cart_mock_1/checkout']);
  });

  it('reports a closed stall when it closes between preparing and completing (`stallNotOperating`, backend ADR-069)', async () => {
    let now = LUNCH;
    const wrap = (mock) => async (url, init) => {
      if (String(url).endsWith('/checkout/complete')) now = new Date('2026-11-23T14:30:00+07:00');
      return mock(url, init);
    };
    const { apiClient } = client({ now: () => now, wrap });
    const entry = await signedInCartWithLine(apiClient);
    expect(await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' })).toEqual({ ok: false, problem: CheckoutProblem.STALL_NOT_OPERATING });
    expect(useCartStore.getState().entryFor(LUNCH_STALL.id)).toEqual(entry);
  });

  it('maps a mode the stall withdrew to the mode field, without a reset (`fulfillmentModeUnavailable`, backend ADR-058 D7, ADR-069)', async () => {
    // The stall stops delivering after the details were saved: checkout refuses SELF_DELIVERY.
    let withdrawn = false;
    const wrap = (mock) => async (url, init) => {
      const path = new URL(String(url), 'http://x').pathname;
      if (withdrawn && path.endsWith('/checkout')) return new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'DOMAIN_CONFLICT', message: 'The stall no longer offers this fulfillment mode; choose another one', reason: 'fulfillmentModeUnavailable' }] }), { status: 409, headers: { 'Content-Type': 'application/json' } });
      return mock(url, init);
    };
    const { apiClient, calls } = client({ wrap });
    const entry = await signedInCartWithLine(apiClient);
    await apiClient.put(`/carts/${entry.cartId}/fulfillment`, DELIVERY);
    withdrawn = true;
    const before = calls().length;
    // The form still sends the delivery details it showed; the PUT is accepted by the mock, which keeps its own modes.
    expect(await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' })).toEqual({
      ok: false,
      problem: CheckoutProblem.INVALID,
      fieldErrors: { mode: 'Gian hàng không còn nhận cách này. Chọn cách nhận món khác.' },
    });
    expect(calls().slice(before)).not.toContain('POST /api/carts/cart_mock_1/checkout/reset');
  });

  it('keeps a 403 on a signed-in cart a failure, not a sign-in (no `signInRequired` reason)', async () => {
    const wrap = (mock) => async (url, init) =>
      String(url).endsWith('/checkout') ? new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'VALIDATION_ERROR', message: 'Cart access is not permitted' }] }), { status: 403, headers: { 'Content-Type': 'application/json' } }) : mock(url, init);
    const { apiClient } = client({ wrap });
    const entry = await signedInCartWithLine(apiClient);
    expect(await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' })).toMatchObject({ ok: false, problem: CheckoutProblem.FAILED });
  });

  it('maps each reason of backend ADR-069 D3 to a problem, without reading the cart or the stall', () => {
    const withReason = (status, reason) => new ApiRequestError({ status, errors: [{ code: status === 403 ? 'VALIDATION_ERROR' : 'DOMAIN_CONFLICT', message: 'x', reason }] });
    expect(toCheckoutProblem(withReason(403, 'signInRequired'))).toEqual({ problem: CheckoutProblem.SIGN_IN_REQUIRED });
    // After the IAM cutover (backend E20-T10) the 403 envelope code is FORBIDDEN; the reason decides, not the code.
    expect(toCheckoutProblem(new ApiRequestError({ status: 403, errors: [{ code: 'FORBIDDEN', message: 'x', reason: 'signInRequired' }] }))).toEqual({ problem: CheckoutProblem.SIGN_IN_REQUIRED });
    expect(toCheckoutProblem(new ApiRequestError({ status: 401, errors: [{ code: 'UNAUTHORIZED', message: 'x', reason: 'signInRequired' }] }))).toEqual({ problem: CheckoutProblem.SIGN_IN_REQUIRED });
    expect(toCheckoutProblem(withReason(409, 'stallNotOperating'))).toEqual({ problem: CheckoutProblem.STALL_NOT_OPERATING });
    expect(toCheckoutProblem(withReason(409, 'surveyRewardBoundToAnotherCustomer'))).toEqual({ problem: CheckoutProblem.SURVEY_REWARD_BOUND });
    expect(toCheckoutProblem(withReason(403, 'surveyRewardNeedsAccount'))).toEqual({ problem: CheckoutProblem.SURVEY_REWARD_NEEDS_ACCOUNT });
    expect(toCheckoutProblem(withReason(409, 'surveyRewardNeedsAccount'))).toEqual({ problem: CheckoutProblem.SURVEY_REWARD_NEEDS_ACCOUNT });
    expect(toCheckoutProblem(withReason(409, 'fulfillmentModeUnavailable'))).toMatchObject({ problem: CheckoutProblem.INVALID, fieldErrors: { mode: expect.any(String) } });
    expect(toCheckoutProblem(withReason(409, 'fulfillmentNotSupported'))).toMatchObject({ problem: CheckoutProblem.INVALID, fieldErrors: { mode: expect.any(String) } });
    expect(toCheckoutProblem(withReason(409, 'providerNotOffered'))).toMatchObject({ problem: CheckoutProblem.INVALID, fieldErrors: { providerId: expect.any(String) } });
    for (const reason of ['noPayableBalance', 'alreadyPaid', 'alreadyCompleted', 'cartCompleted']) expect(toCheckoutProblem(withReason(409, reason))).toMatchObject({ problem: CheckoutProblem.CART_CHANGED });
    // A 409 without a reason (an older backend build) is a changed cart, never guessed further.
    expect(toCheckoutProblem(new ApiRequestError({ status: 409, errors: [{ code: 'DOMAIN_CONFLICT', message: 'x' }] }))).toMatchObject({ problem: CheckoutProblem.CART_CHANGED });
  });

  it('asks for the details when the cart lists fulfillment_missing, without a reset (backend ADR-058 D7)', async () => {
    // The details request is lost before the backend stores it.
    const wrap = (mock) => async (url, init) => (String(url).endsWith('/fulfillment') ? new Response(JSON.stringify({ data: {}, meta: null, errors: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }) : mock(url, init));
    const { apiClient, calls } = client({ wrap });
    const entry = await signedInCartWithLine(apiClient);
    const before = calls().length;
    expect(await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' })).toEqual({ ok: false, problem: CheckoutProblem.DETAILS_REQUIRED });
    expect(calls().slice(before)).toEqual(['PUT /api/carts/cart_mock_1/fulfillment', 'POST /api/carts/cart_mock_1/checkout', 'GET /api/carts/cart_mock_1']);
  });

  it('maps a mode the stall no longer offers to the mode field (backend ADR-058 D7)', () => {
    const unavailable = new ApiRequestError({ status: 409, kind: ErrorKind.CONFLICT, errors: [{ code: 'fulfillmentModeUnavailable', message: 'x' }] });
    expect(toCheckoutProblem(unavailable)).toEqual({ problem: CheckoutProblem.INVALID, fieldErrors: { mode: 'Gian hàng không còn nhận cách này. Chọn cách nhận món khác.' } });
  });

  it('returns the backend field errors by field', async () => {
    const { apiClient } = client();
    const entry = await signedInCartWithLine(apiClient);
    const result = await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: { mode: 'PICKUP' }, providerId: 'cod' });
    expect(result).toEqual({ ok: false, problem: CheckoutProblem.INVALID, fieldErrors: { mode: 'Gian hàng không nhận cách này. Chọn cách nhận món khác.' } });
    const tooLong = await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: { mode: 'SELF_DELIVERY', address: { block: 'B'.repeat(65), unit: '1' } }, providerId: 'cod' });
    expect(tooLong).toEqual({ ok: false, problem: CheckoutProblem.INVALID, fieldErrors: { 'address.block': 'Kiểm tra lại block hoặc toà nhà.' } });
  });
});

describe('toCheckoutDetails (client checks)', () => {
  const options = { modes: ['SELF_DELIVERY', 'PICKUP'], paymentMethods: ['cod', 'vietqr_direct'] };
  it('builds the R12 body and checks required fields in Vietnamese', () => {
    expect(toCheckoutDetails({ mode: 'SELF_DELIVERY', block: ' A2 ', unit: '04.12', note: '  ', paymentMethod: 'cod' }, options)).toEqual({ body: { mode: 'SELF_DELIVERY', address: { block: 'A2', unit: '04.12' } }, fieldErrors: {} });
    expect(toCheckoutDetails({ mode: 'PICKUP', block: 'ignored', note: 'Lấy lúc 7 giờ', paymentMethod: 'vietqr_direct' }, options)).toEqual({ body: { mode: 'PICKUP', note: 'Lấy lúc 7 giờ' }, fieldErrors: {} });
    expect(toCheckoutDetails({ mode: 'SELF_DELIVERY', block: '', unit: ' ', note: 'x'.repeat(501), paymentMethod: '' }, options).fieldErrors).toEqual({
      'address.block': 'Nhập block hoặc toà nhà.',
      'address.unit': 'Nhập số căn hộ.',
      note: 'Ghi chú tối đa 500 ký tự.',
      providerId: 'Chọn cách thanh toán.',
    });
    expect(toCheckoutDetails({ mode: 'PICKUP', paymentMethod: 'cod' }, { ...options, modes: ['SELF_DELIVERY'] }).fieldErrors).toEqual({ mode: 'Chọn cách nhận món.' });
    // ADR-011 D1: no method is valid when the cart offers none.
    expect(toCheckoutDetails({ mode: 'PICKUP', paymentMethod: 'cod' }, { modes: ['PICKUP'] }).fieldErrors).toEqual({ providerId: 'Chọn cách thanh toán.' });
    // Backend ADR-058 D2: at most 64 characters each.
    expect(toCheckoutDetails({ mode: 'SELF_DELIVERY', block: 'B'.repeat(65), unit: 'U'.repeat(64), paymentMethod: 'cod' }, options).fieldErrors).toEqual({ 'address.block': 'Block hoặc toà nhà tối đa 64 ký tự.' });
  });
});

// E05-T04 (ADR-017 D6, D9; backend ADR-069, E17-T12): a cart that holds a slot, against the cart mock of the built R31 and R34 shapes (backend E07-T25, E07-T26).
describe('checkout of a booking cart (ADR-017 D6, D9)', () => {
  const VARIANT = 'var_mock_court_hour';
  async function bookingCart(view, { slotId = 'slot_mock_2', quantity = 2 } = {}) {
    useSessionStore.getState().signIn('id-token-1');
    useSessionStore.getState().setCustomerId('cus_1');
    const { openCart } = await import('../carts/carts.js');
    const entry = await openCart(view.apiClient, { stall: LUNCH_STALL, cluster: CLUSTER });
    await view.apiClient.post(`/carts/${entry.cartId}/line-items`, { variantId: VARIANT, quantity, slotId });
    return entry;
  }

  it('the built read offers no cash for a cart that holds a slot (backend ADR-077), and both methods for an ordinary cart', async () => {
    const view = client();
    const entry = await bookingCart(view);
    const cart = await fetchCart(view.apiClient, entry);
    expect(cart.paymentMethods).toEqual(['vietqr_direct']);
    expect(offeredPaymentMethods(cart)).toEqual(['vietqr_direct']);
    expect(offeredPaymentMethods({ paymentMethods: ['cod', 'vietqr_direct'] })).toEqual(['cod', 'vietqr_direct']);
  });

  it('a mixed cart omits cash too, reads `booking: null` on the ordinary line, and cash is still refused first with its reason', async () => {
    const view = client();
    const entry = await bookingCart(view);
    await view.apiClient.post(`/carts/${entry.cartId}/line-items`, { variantId: 'var_mock_07_1', quantity: 1 });
    const cart = await fetchCart(view.apiClient, entry);
    expect(cart.items.map((i) => i.booking !== null)).toEqual([true, false]);
    expect(cart.paymentMethods).toEqual(['vietqr_direct']);
    expect(cart.hasBooking).toBe(true);
    const refused = await placeOrder(view.apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' });
    expect(refused).toMatchObject({ ok: false, problem: CheckoutProblem.BOOKING_PREPAID_ONLY });
  });

  it('refuses cash by its reason (`422` `bookingPrepaidOnly`) and keeps the cart; VietQR places the order', async () => {
    const view = client();
    const entry = await bookingCart(view);
    const refused = await placeOrder(view.apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' });
    expect(refused).toMatchObject({ ok: false, problem: CheckoutProblem.BOOKING_PREPAID_ONLY });
    expect(useCartStore.getState().entryFor(LUNCH_STALL.id)).not.toBeNull();
    expect(await placeOrder(view.apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'vietqr_direct' })).toMatchObject({ ok: true });
  });

  it('a live hold is renewed by checkout: a hold 10 minutes old still completes 10 minutes later', async () => {
    let clock = LUNCH;
    const view = client({ now: () => clock });
    const entry = await bookingCart(view);
    clock = new Date(LUNCH.getTime() + 10 * 60 * 1000);
    const prepared = await placeOrder(view.apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'vietqr_direct', completionAttempts: 1 });
    expect(prepared.ok).toBe(true);
  });

  it('a lapsed hold is `holdLapsed` and the slot stays in the cart for "Chọn lại giờ"', async () => {
    let clock = LUNCH;
    const view = client({ now: () => clock });
    const entry = await bookingCart(view);
    clock = new Date(LUNCH.getTime() + 16 * 60 * 1000);
    expect(await placeOrder(view.apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'vietqr_direct' })).toMatchObject({ ok: false, problem: CheckoutProblem.HOLD_LAPSED });
    expect(useCartStore.getState().entryFor(LUNCH_STALL.id)).not.toBeNull();
  });

  it('a slot that has started is `slotClosed`, checked before the hold', async () => {
    let clock = LUNCH;
    const view = client({ now: () => clock });
    // The next slot starts at 13:00 (the stall sells until 14:00); at 13:05 it has started and the hold (12:45) has lapsed.
    const entry = await bookingCart(view, { slotId: 'slot_mock_0', quantity: 1 });
    clock = new Date('2026-11-23T13:05:00+07:00');
    expect(await placeOrder(view.apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'vietqr_direct' })).toMatchObject({ ok: false, problem: CheckoutProblem.SLOT_UNAVAILABLE });
  });

  it('maps each booking reason to a problem, and leaves a 409 without one as a cart change', () => {
    const refusal = (status, kind, reason) => new ApiRequestError({ status, kind, errors: [{ code: 'X', message: 'x', ...(reason ? { reason } : {}) }] });
    expect(toCheckoutProblem(refusal(422, ErrorKind.UNPROCESSABLE, 'bookingPrepaidOnly')).problem).toBe(CheckoutProblem.BOOKING_PREPAID_ONLY);
    for (const reason of ['slotFull', 'slotClosed', 'slotNotFound']) expect(toCheckoutProblem(refusal(409, ErrorKind.CONFLICT, reason)).problem).toBe(CheckoutProblem.SLOT_UNAVAILABLE);
    expect(toCheckoutProblem(refusal(409, ErrorKind.CONFLICT, 'holdLapsed')).problem).toBe(CheckoutProblem.HOLD_LAPSED);
    expect(toCheckoutProblem(refusal(409, ErrorKind.CONFLICT)).problem).toBe(CheckoutProblem.CART_CHANGED);
  });
});
