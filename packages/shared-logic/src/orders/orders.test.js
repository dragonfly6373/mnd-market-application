import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorKind, createStorefrontApiClient } from '../api/storefront-api.js';
import { addToStallCart } from '../carts/carts.js';
import { placeOrder } from '../checkout/checkout.js';
import { MOCK_PAYEE, createOrderBook, createStorefrontMockFetch, crc16, orderRoutes, vietQrPayload } from '../mocks/index.js';
import { useCartStore } from '../stores/cart-store.js';
import { useSessionStore } from '../stores/session-store.js';
import { fetchStallByStore } from '../stalls/stalls.js';
import {
  BuyerStatus,
  ORDER_PAGE_SIZE,
  PaymentView,
  buyerStatusLabel,
  fetchOrder,
  fetchOrdersPage,
  fetchPaymentInstructions,
  isKnownBuyerStatus,
  needsPaymentInstructions,
  paymentViewFor,
  toOrder,
  toOrderSummary,
  toPaymentInstructions,
} from './orders.js';

// ADR-007 D1, D3, D5, D6 against the order mock (built `GET /me/orders/{id}`; provisional R13).
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const CLUSTER = { id: 'cl_mock_ehome3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const LUNCH_STALL = { id: 'stl_mock_lunch', storeId: 'st_mock_lunch', name: 'Cơm Nhà Lan' };
const DELIVERY = { mode: 'SELF_DELIVERY', address: { block: 'Block A2', unit: '04.12' } };

function client() {
  const fetchImpl = vi.fn(createStorefrontMockFetch({ now: () => LUNCH }));
  return { apiClient: createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl }), fetchImpl };
}

async function orderWith(apiClient, providerId, variantId = 'var_mock_07_1') {
  useSessionStore.getState().signIn('id-token-1');
  useSessionStore.getState().setCustomerId('cus_1');
  await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId, quantity: 2 });
  const entry = useCartStore.getState().entryFor(LUNCH_STALL.id);
  const result = await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId });
  return result.orderId;
}

beforeEach(() => {
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

describe('the order lines of the mock, as the built backend sends them (backend ADR-066 D3, D4)', () => {
  it('sends the variant title as `title` and the dish as `productTitle`; the line shows the dish with its option', async () => {
    const { apiClient } = client();
    const orderId = await orderWith(apiClient, 'cod', 'var_mock_06_2');
    const { data } = await apiClient.get(`/me/orders/${orderId}`);
    expect(data.items).toEqual([expect.objectContaining({ title: 'Phần đặc biệt', productTitle: 'Cơm tấm sườn bì chả', variantTitle: 'Phần đặc biệt' })]);
    expect((await fetchOrder(apiClient, orderId)).lines).toEqual([{ id: `${orderId}:var_mock_06_2`, productId: expect.any(String), title: 'Cơm tấm sườn bì chả', variantTitle: 'Phần đặc biệt', quantity: 2, unitPrice: 55000, subtotal: 110000 }]);
  });

  it('hides a dish’s only variant when its title repeats the dish name (backend ADR-067 D4; user decision 2026-12-01)', async () => {
    const { apiClient } = client();
    const orderId = await orderWith(apiClient, 'cod', 'var_mock_07_1');
    const { data } = await apiClient.get(`/me/orders/${orderId}`);
    // The built backend never sends a blank variant title; the mock's only variant repeats the dish name.
    expect(data.items).toEqual([expect.objectContaining({ title: 'Cơm gà xối mỡ', productTitle: 'Cơm gà xối mỡ', variantTitle: 'Cơm gà xối mỡ' })]);
    expect((await fetchOrder(apiClient, orderId)).lines).toEqual([expect.objectContaining({ title: 'Cơm gà xối mỡ', variantTitle: null })]);
    const differs = toOrder({ id: 'o1', totals: { currencyCode: 'VND' }, items: [{ productTitle: 'Cơm gà', title: 'Phần thường', variantTitle: 'Phần thường', quantity: 1 }] });
    expect(differs.lines[0].variantTitle).toBe('Phần thường');
  });
});

describe('the order and its instructions (mock)', () => {
  it('reads a completed VietQR order, then its instructions with a valid EMVCo payload', async () => {
    const { apiClient } = client();
    const orderId = await orderWith(apiClient, 'vietqr_direct');
    const order = await fetchOrder(apiClient, orderId);
    expect(order).toEqual({
      id: orderId,
      displayId: '1043',
      storeId: 'st_mock_lunch',
      total: 90000,
      creditTotal: 0,
      shippingTotal: 0,
      providerId: 'vietqr_direct',
      paymentState: 'pending_collection',
      buyerStatus: 'awaiting_payment_confirmation',
      fulfillmentMode: 'DELIVERY',
      lines: [{ id: `${orderId}:var_mock_07_1`, productId: expect.any(String), title: 'Cơm gà xối mỡ', variantTitle: null, quantity: 2, unitPrice: 45000, subtotal: 90000 }],
      deliveryAddress: { block: 'Block A2', unit: '04.12' },
      createdAt: expect.stringMatching(/^2026-11-23T/),
      canceledAt: null,
      deliveredAt: null,
      returnWindowEndsAt: null,
    });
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
  it('reads the shipping total of the order (backend ADR-093)', () => {
    expect(toOrder({ id: 'o2', currencyCode: 'VND', totals: { currencyCode: 'VND', total: 35000, shippingTotal: 10000 } }).shippingTotal).toBe(10000);
    expect(toOrder({ id: 'o3', currencyCode: 'VND', totals: { currencyCode: 'VND', total: 35000, shippingSubtotal: 10000 } }).shippingTotal).toBe(10000);
    expect(toOrder({ id: 'o4', currencyCode: 'VND', totals: { currencyCode: 'VND', total: 25000 } }).shippingTotal).toBe(0);
  });

  it('reads the delivery and the end of the return window as instants, null otherwise (store R43)', () => {
    const order = toOrder({ id: 'o1', deliveredAt: '2026-12-04T02:30:00Z', returnWindowEndsAt: '2026-12-11T17:00:00Z' });
    expect([order.deliveredAt, order.returnWindowEndsAt]).toEqual(['2026-12-04T02:30:00Z', '2026-12-11T17:00:00Z']);
    const none = toOrder({ id: 'o2', deliveredAt: null, returnWindowEndsAt: 'next week' });
    expect([none.deliveredAt, none.returnWindowEndsAt]).toEqual([null, null]);
  });

  it('reads the order whitelist only, whole VND', () => {
    const order = toOrder({ id: 'o1', displayId: '7', currencyCode: 'VND', totals: { currencyCode: 'VND', total: '45000.00' }, payment: { providerId: 'cod', state: 'weird' }, fulfillment: { mode: 'PICKUP' }, deliveryAddress: { address1: 'Block A2' }, items: [{ title: 'x' }] });
    expect(order).toEqual({ id: 'o1', displayId: '7', storeId: null, total: 45000, creditTotal: 0, shippingTotal: 0, providerId: 'cod', paymentState: null, buyerStatus: null, fulfillmentMode: 'PICKUP', lines: [], deliveryAddress: null, createdAt: null, canceledAt: null, deliveredAt: null, returnWindowEndsAt: null });
    // A pickup order has no delivery address to show; a line without a quantity is left out.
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

describe('the order detail fields (E02-T10)', () => {
  const RAW = {
    id: 'o1',
    displayId: '1043',
    storeId: 'st_1',
    status: 'pending',
    buyerStatus: 'out_for_delivery',
    currencyCode: 'VND',
    totals: { currencyCode: 'VND', total: '95000.00', merchandiseSubtotal: '95000.00' },
    items: [
      { title: 'Phần đặc biệt', productTitle: ' Cơm tấm ', variantTitle: 'Phần đặc biệt', thumbnail: 'https://x/t.jpg', productId: 'p1', variantId: 'v1', quantity: '1.000', unitPrice: '55000.00', subtotal: '55000.00' },
      { title: 'Trà tắc', productTitle: null, variantTitle: null, quantity: 2, unitPrice: 20000, subtotal: 40000 },
      { title: 'Bad', quantity: 0.5, unitPrice: 1, subtotal: 1 },
      { title: '', quantity: 1 },
    ],
    payment: { providerId: 'cod', state: 'pending_collection' },
    fulfillment: { mode: 'DELIVERY', state: 'shipped' },
    deliveryAddress: { firstName: 'Lan', lastName: 'Trần', company: 'ACME', address1: ' Block A2 ', address2: '04.12', city: 'HCM', province: 'HCM', countryCode: 'vn', postalCode: '700000', phone: '+84912345678' },
    createdAt: '2026-11-23T05:31:00Z',
    updatedAt: '2026-11-23T05:40:00Z',
    canceledAt: null,
    metadata: { paymentCollectionId: 'pc_1' },
    merchantPhone: '+84987654321',
    staff: { id: 'u_1', name: 'Staff' },
  };

  it('keeps the lines, the block and unit of the address, and the times; nothing else', () => {
    const order = toOrder(RAW);
    expect(order.lines).toEqual([
      { id: null, productId: 'p1', title: 'Cơm tấm', variantTitle: 'Phần đặc biệt', quantity: 1, unitPrice: 55000, subtotal: 55000 },
      { id: null, productId: null, title: 'Trà tắc', variantTitle: null, quantity: 2, unitPrice: 20000, subtotal: 40000 },
    ]);
    expect(order.deliveryAddress).toEqual({ block: 'Block A2', unit: '04.12' });
    expect(order).toMatchObject({ storeId: 'st_1', total: 95000, buyerStatus: 'out_for_delivery', createdAt: '2026-11-23T05:31:00Z', canceledAt: null });
    const kept = JSON.stringify(order);
    for (const secret of ['Lan', 'Trần', 'ACME', '+849', 'HCM', '700000', 'pc_1', 'u_1', 'Staff', 'thumbnail', 'v1']) expect(kept).not.toContain(secret);
  });

  it('names a line by its productTitle, falling back to title, with variantTitle as the option (backend ADR-066 D4)', () => {
    const line = (raw) => toOrder({ ...RAW, items: [{ quantity: 1, unitPrice: 1, subtotal: 1, ...raw }] }).lines[0] ?? null;
    expect(line({ title: 'Phần đặc biệt', productTitle: 'Cơm tấm', variantTitle: 'Phần đặc biệt' })).toMatchObject({ title: 'Cơm tấm', variantTitle: 'Phần đặc biệt' });
    expect(line({ title: 'Cơm gà', productTitle: '  ', variantTitle: null })).toMatchObject({ title: 'Cơm gà', variantTitle: null });
    expect(line({ title: 'Cơm gà' })).toMatchObject({ title: 'Cơm gà' });
    expect(line({ title: '', productTitle: 'Cơm tấm' })).toMatchObject({ title: 'Cơm tấm' });
    expect(line({ title: '', productTitle: null })).toBeNull();
  });

  it('drops amounts outside VND, an address with neither part, and a time that is not an ISO instant', () => {
    const order = toOrder({ ...RAW, currencyCode: 'USD', totals: { currencyCode: 'USD', total: 5 }, deliveryAddress: { address1: ' ', address2: null, phone: '+84912345678' }, createdAt: 'yesterday', canceledAt: '2026-13-45T00:00:00Z' });
    expect(order.total).toBeNull();
    expect(order.lines.map((line) => [line.unitPrice, line.subtotal])).toEqual([[null, null], [null, null]]);
    expect(order.deliveryAddress).toBeNull();
    expect(order.createdAt).toBeNull();
    expect(order.canceledAt).toBeNull();
  });

  it('reads a list row whitelist only', () => {
    const row = toOrderSummary({ id: 'o1', displayId: '1043', storeId: 'st_1', status: 'pending', buyerStatus: 'preparing', currencyCode: 'VND', total: '90000.00', itemCount: 2, payment: { providerId: 'cod', state: 'pending_collection' }, createdAt: '2026-11-23T05:31:00+07:00', merchantPhone: '+84987654321', metadata: { x: 1 } });
    expect(row).toEqual({ id: 'o1', displayId: '1043', storeId: 'st_1', total: 90000, buyerStatus: 'preparing', itemCount: 2, createdAt: '2026-11-23T05:31:00+07:00' });
    expect(toOrderSummary({ id: 'o2', currencyCode: 'USD', total: 5, itemCount: -1 })).toMatchObject({ total: null, itemCount: null, displayId: null });
    expect(toOrderSummary({ displayId: '1' })).toBeNull();
  });
});

describe('buyer status wording (ADR-003 D5)', () => {
  it('words the seven backend values, and any other value as "Đang xử lý"', () => {
    expect(Object.values(BuyerStatus).map((value) => [value, buyerStatusLabel(value)])).toEqual([
      ['awaiting_payment_confirmation', 'Chờ gian hàng xác nhận thanh toán'],
      ['preparing', 'Đang chuẩn bị'],
      ['ready_for_pickup', 'Sẵn sàng để nhận'],
      ['out_for_delivery', 'Đang giao'],
      ['completed', 'Đã hoàn thành'],
      ['canceled', 'Đã huỷ'],
      ['on_hold', 'Đang chờ xử lý'],
    ]);
    for (const value of ['shipped', '', null, undefined, 'toString', '__proto__']) {
      expect(isKnownBuyerStatus(value)).toBe(false);
      expect(buyerStatusLabel(value)).toBe('Đang xử lý');
    }
  });
});

describe('the order list and the stall by store (mock)', () => {
  it('pages the orders newest first, 20 at a time, with the newly placed order on top', async () => {
    const { apiClient, fetchImpl } = client();
    const placed = await orderWith(apiClient, 'cod');
    const first = await fetchOrdersPage(apiClient, { page: 0 });
    expect(first.orders).toHaveLength(ORDER_PAGE_SIZE);
    expect(first.hasMore).toBe(true);
    expect(first.orders[0]).toMatchObject({ id: placed, displayId: '1043', storeId: 'st_mock_lunch', total: 90000, buyerStatus: 'awaiting_payment_confirmation', itemCount: 1 });
    const second = await fetchOrdersPage(apiClient, { page: 1 });
    expect(second.orders).toHaveLength(25 - ORDER_PAGE_SIZE);
    expect(second.hasMore).toBe(false);
    const times = [...first.orders, ...second.orders].map((order) => Date.parse(order.createdAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    const url = new URL(String(fetchImpl.mock.calls.at(-1)[0]), 'http://x');
    expect(url.pathname).toBe('/api/me/orders');
    expect(Object.fromEntries(url.searchParams)).toEqual({ page: '1', limit: '20' });
  });

  it('refuses the list without a session and a limit over 50', async () => {
    const { apiClient } = client();
    await expect(fetchOrdersPage(apiClient)).rejects.toMatchObject({ status: 403 });
    useSessionStore.getState().signIn('id-token-1');
    await expect(fetchOrdersPage(apiClient, { limit: 51 })).rejects.toMatchObject({ kind: ErrorKind.VALIDATION });
  });

  it('finds a stall by its store, and 404s a store that is not a stall', async () => {
    const { apiClient, fetchImpl } = client();
    expect(await fetchStallByStore(apiClient, 'st_mock_lunch')).toMatchObject({ id: 'stl_mock_lunch', name: 'Cơm Nhà Lan', locationLabel: 'Block B, Kiot 03' });
    expect(new URL(String(fetchImpl.mock.calls.at(-1)[0]), 'http://x').search).toBe('?storeId=st_mock_lunch');
    await expect(fetchStallByStore(apiClient, 'st_mock_closed')).rejects.toMatchObject({ kind: ErrorKind.NOT_FOUND });
  });
});

describe('the return window of a mock order (store R43)', () => {
  it('is null until delivered, open for a recent delivery and closed for order_mock_past_9, ending at midnight market time', async () => {
    const { apiClient } = client();
    useSessionStore.getState().signIn('id-token-1');
    const open = await fetchOrder(apiClient, 'order_mock_past_1');
    expect(open.deliveredAt).not.toBeNull();
    expect(Date.parse(open.returnWindowEndsAt)).toBeGreaterThan(LUNCH.getTime());
    // Start of a market day: 17:00Z.
    expect(open.returnWindowEndsAt).toMatch(/T17:00:00\.000Z$/);
    const closed = await fetchOrder(apiClient, 'order_mock_past_9');
    expect(Date.parse(closed.returnWindowEndsAt)).toBeLessThan(LUNCH.getTime());
    const preparing = await fetchOrder(apiClient, 'order_mock_paid');
    expect([preparing.deliveredAt, preparing.returnWindowEndsAt]).toEqual([null, null]);
  });
});
