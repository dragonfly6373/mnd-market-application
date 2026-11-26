import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorKind, createStorefrontApiClient } from '../api/storefront-api.js';
import { addToStallCart } from '../carts/carts.js';
import { placeOrder } from '../checkout/checkout.js';
import { MOCK_PAYEE, createOrderBook, createStorefrontMockFetch, crc16, orderRoutes, vietQrPayload } from '../mocks/index.js';
import { useCartStore } from '../stores/cart-store.js';
import { useSessionStore } from '../stores/session-store.js';
import { PaymentView, fetchOrder, fetchPaymentInstructions, needsPaymentInstructions, paymentViewFor, toOrder, toPaymentInstructions } from './orders.js';

// ADR-007 D1, D3, D5, D6 against the order mock (built `GET /me/orders/{id}`; provisional R13).
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const CLUSTER = { id: 'cl_mock_ehome3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const LUNCH_STALL = { id: 'stl_mock_lunch', storeId: 'st_mock_lunch', name: 'Cơm Nhà Lan' };
const DELIVERY = { mode: 'SELF_DELIVERY', address: { block: 'Block A2', unit: '04.12' } };

function client() {
  const fetchImpl = vi.fn(createStorefrontMockFetch({ now: () => LUNCH }));
  return { apiClient: createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl }), fetchImpl };
}

async function orderWith(apiClient, providerId) {
  useSessionStore.getState().signIn('id-token-1');
  useSessionStore.getState().setCustomerId('cus_1');
  await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_07_1', quantity: 2 });
  const entry = useCartStore.getState().entryFor(LUNCH_STALL.id);
  const result = await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId });
  return result.orderId;
}

beforeEach(() => {
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

describe('the order and its instructions (mock)', () => {
  it('reads a completed VietQR order, then its instructions with a valid EMVCo payload', async () => {
    const { apiClient } = client();
    const orderId = await orderWith(apiClient, 'vietqr_direct');
    const order = await fetchOrder(apiClient, orderId);
    expect(order).toEqual({ id: orderId, displayId: '1043', total: 90000, providerId: 'vietqr_direct', paymentState: 'pending_collection', buyerStatus: 'awaiting_payment_confirmation', fulfillmentMode: 'DELIVERY' });
    expect(needsPaymentInstructions(order)).toBe(true);

    const instructions = await fetchPaymentInstructions(apiClient, orderId);
    expect(instructions).toMatchObject({ amount: 90000, reference: '1043', payee: MOCK_PAYEE, state: 'pending_collection' });
    expect(instructions.qrPayload).toBe(vietQrPayload({ bankBin: '970000', accountNumber: '000123456789', amount: 90000, reference: '1043' }));
    expect(instructions.qrPayload.slice(-4)).toBe(crc16(instructions.qrPayload.slice(0, -4)));
    expect(paymentViewFor(order, instructions)).toBe(PaymentView.VIETQR);
  });

  it('gives a cash order no instructions (404), and refuses a caller without a session', async () => {
    const { apiClient } = client();
    const orderId = await orderWith(apiClient, 'cod');
    const order = await fetchOrder(apiClient, orderId);
    expect(needsPaymentInstructions(order)).toBe(false);
    expect(paymentViewFor(order, undefined)).toBe(PaymentView.CASH);
    await expect(fetchPaymentInstructions(apiClient, orderId)).rejects.toMatchObject({ kind: ErrorKind.NOT_FOUND });
    useSessionStore.getState().signOut();
    await expect(fetchOrder(apiClient, orderId)).rejects.toMatchObject({ status: 403 });
    await expect(fetchOrder(apiClient, 'order_unknown')).rejects.toMatchObject({ status: 403 });
  });

  it('finds the settled orders, and 404s an unknown one', async () => {
    const { apiClient } = client();
    useSessionStore.getState().signIn('id-token-1');
    expect(paymentViewFor(await fetchOrder(apiClient, 'order_mock_paid'))).toBe(PaymentView.CAPTURED);
    expect(paymentViewFor(await fetchOrder(apiClient, 'order_mock_canceled'))).toBe(PaymentView.CANCELED);
    await expect(fetchOrder(apiClient, 'order_unknown')).rejects.toMatchObject({ kind: ErrorKind.NOT_FOUND });
  });
});

describe('instructions after confirmation or cancellation (backend ADR-060 D7)', () => {
  it('withholds the payload, payee and reference once the collection is no longer awaiting payment (mock)', () => {
    const book = createOrderBook();
    book.record({ id: 'ord_x', storeId: 'st_mock_lunch', providerId: 'vietqr_direct', total: 90000, fulfillmentMode: 'DELIVERY' });
    const read = () => orderRoutes({ book })['GET /orders/:orderId/payment-instructions']({ params: { orderId: 'ord_x' }, headers: new Headers({ Authorization: 'Bearer t' }) }).body.data;
    expect(read()).toMatchObject({ state: 'pending_collection', reference: expect.any(String), payee: MOCK_PAYEE });
    book.orders.get('ord_x').paymentState = 'captured';
    expect(read()).toMatchObject({ state: 'captured', qrPayload: null, payee: null, reference: null, amount: { amount: 90000, currencyCode: 'VND' } });
  });

  it('reads a withheld response as its state, so the screen says confirmed or cancelled, not unavailable', () => {
    const order = { providerId: 'vietqr_direct', paymentState: 'pending_collection', buyerStatus: 'awaiting_payment_confirmation' };
    const captured = toPaymentInstructions({ displayId: '1043', qrPayload: null, payee: null, reference: null, amount: { amount: 90000, currencyCode: 'VND' }, state: 'captured' });
    expect(captured).toEqual({ qrPayload: null, amount: null, reference: null, displayId: '1043', payee: null, state: 'captured' });
    expect(paymentViewFor(order, captured)).toBe(PaymentView.CAPTURED);
    expect(paymentViewFor(order, toPaymentInstructions({ qrPayload: null, payee: null, reference: null, state: 'canceled' }))).toBe(PaymentView.CANCELED);
    // Awaiting payment without a payload is still not showable.
    expect(toPaymentInstructions({ qrPayload: null, amount: { amount: 90000, currencyCode: 'VND' }, reference: '1043', state: 'pending_collection' })).toBeNull();
  });
});

describe('toOrder and toPaymentInstructions', () => {
  it('reads the order whitelist only, whole VND', () => {
    const order = toOrder({ id: 'o1', displayId: '7', currencyCode: 'VND', totals: { currencyCode: 'VND', total: '45000.00' }, payment: { providerId: 'cod', state: 'weird' }, fulfillment: { mode: 'PICKUP' }, deliveryAddress: { address1: 'Block A2' }, items: [{ title: 'x' }] });
    expect(order).toEqual({ id: 'o1', displayId: '7', total: 45000, providerId: 'cod', paymentState: null, buyerStatus: null, fulfillmentMode: 'PICKUP' });
    expect(JSON.stringify(order)).not.toMatch(/Block A2/);
    expect(toOrder({ id: 'o2', totals: { currencyCode: 'USD', total: 5 } }).total).toBeNull();
    expect(toOrder({})).toBeNull();
  });

  it('keeps the payload exactly as sent, and refuses what cannot be shown as received', () => {
    const raw = { qrPayload: '000201ABC6304FFFF', amount: { amount: 90000, currencyCode: 'VND' }, reference: ' MND 1 ', payee: { bankBin: '970000' }, state: 'pending_collection' };
    expect(toPaymentInstructions(raw)).toMatchObject({ qrPayload: '000201ABC6304FFFF', reference: ' MND 1 ', amount: 90000, payee: { bankName: null, bankBin: '970000', accountNumber: null, accountName: null } });
    expect(toPaymentInstructions({ ...raw, qrPayload: ' 000201ABC6304FFFF' })).toBeNull();
    expect(toPaymentInstructions({ ...raw, qrPayload: '' })).toBeNull();
    expect(toPaymentInstructions({ ...raw, amount: { amount: 4.5, currencyCode: 'VND' } })).toBeNull();
    expect(toPaymentInstructions({ ...raw, amount: { amount: 5, currencyCode: 'USD' } })).toBeNull();
    expect(toPaymentInstructions({ ...raw, reference: '  ' })).toBeNull();
    expect(toPaymentInstructions(null)).toBeNull();
  });
});

describe('paymentViewFor (ADR-007 D3, D5, D6)', () => {
  const vietqr = { providerId: 'vietqr_direct', paymentState: 'pending_collection', buyerStatus: 'awaiting_payment_confirmation' };
  const ready = { state: 'pending_collection', qrPayload: '000201' };
  it.each([
    ['VietQR awaiting, with instructions', vietqr, ready, PaymentView.VIETQR],
    ['VietQR awaiting, instructions missing or malformed', vietqr, null, PaymentView.UNAVAILABLE],
    ['VietQR, the stall confirmed since the order read', vietqr, { state: 'captured' }, PaymentView.CAPTURED],
    ['VietQR, cancelled since the order read', vietqr, { state: 'canceled' }, PaymentView.CANCELED],
    ['VietQR, instructions in another state', vietqr, { state: 'failed' }, PaymentView.PROCESSING],
    ['VietQR not yet awaiting collection', { ...vietqr, paymentState: 'awaiting' }, undefined, PaymentView.PROCESSING],
    ['cash awaiting', { providerId: 'cod', paymentState: 'pending_collection' }, undefined, PaymentView.CASH],
    ['cash collected', { providerId: 'cod', paymentState: 'captured' }, undefined, PaymentView.CAPTURED],
    ['a cancelled order', { ...vietqr, buyerStatus: 'canceled' }, ready, PaymentView.CANCELED],
    ['an unknown provider', { providerId: 'stripe', paymentState: 'pending_collection' }, undefined, PaymentView.PROCESSING],
  ])('%s', (_, order, instructions, view) => {
    expect(paymentViewFor(order, instructions)).toBe(view);
  });
});
