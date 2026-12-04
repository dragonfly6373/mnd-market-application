// Order routes for development and tests (ADR-007, E02-T10). Fictional data only.
// - `GET /me/orders?status=&page=&limit=` and `GET /me/orders/{orderId}` mirror the BUILT backend (E08-T06-B,
//   `BuyerOrderListItem` and `BuyerOrderDetail`): an IAM session only (an API key alone is `403`), newest
//   first, `page` from 0, `limit` 1–50 (else `400`), `404` for an unknown order. The mock has one buyer, so
//   every order is the caller's. The address carries `address1` = block and `address2` = unit (backend
//   ADR-058 D3), plus a fictional name and phone that the storefront must never read.
//   The detail's `fulfillment` carries the buyer's `note` (`null` when absent; backend E08-T17), which the
//   storefront does not read; the list row's `fulfillment` is `{mode, state}` only.
// - `GET /orders/{orderId}/payment-instructions` mirrors the BUILT backend (E08-T15, backend ADR-060, our R13):
//   `{ orderId, displayId, providerId, qrPayload, amount, reference, payee, state }` for a `vietqr_direct` order,
//   `404` for any other provider; outside `pending_collection`, `qrPayload`, `payee` and `reference` are null.
// Orders come from the cart mock's completion (see carts.mock.js), plus seeded orders in settled states.
// The payee is fictional: bank BIN 970000 is not assigned to a bank, so the code cannot move money.
import { MOCK_BOOKING_VARIANT } from './booking.mock.js';
import { MOCK_VARIANTS } from './listings.mock.js';

const variantOf = (id) => MOCK_VARIANTS.get(id) ?? (id === MOCK_BOOKING_VARIANT.variantId ? MOCK_BOOKING_VARIANT : undefined);


const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');

/** The fictional payee of every mock stall. */
export const MOCK_PAYEE = Object.freeze({ bankBin: '970000', bankName: 'Ngân hàng Thử nghiệm', accountNumber: '000123456789', accountName: 'NGUYEN VAN MAU' });

const tlv = (id, value) => `${id}${String(value.length).padStart(2, '0')}${value}`;

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), as EMVCo QR requires; four upper-case hex digits. */
export function crc16(text) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** A NAPAS VietQR (EMVCo) string, as the backend builds it (backend ADR-047 D7): dynamic, to an account, with amount and reference. */
export function vietQrPayload({ bankBin, accountNumber, amount, reference }) {
  const merchant = tlv('00', 'A000000727') + tlv('01', tlv('00', bankBin) + tlv('01', accountNumber)) + tlv('02', 'QRIBFTTA');
  const body = tlv('00', '01') + tlv('01', '12') + tlv('38', merchant) + tlv('53', '704') + tlv('54', String(amount)) + tlv('58', 'VN') + tlv('62', tlv('08', reference)) + '6304';
  return body + crc16(body);
}
const BUYER_STATUSES = ['canceled', 'completed', 'out_for_delivery', 'ready_for_pickup', 'awaiting_payment_confirmation', 'on_hold', 'preparing'];
const MINUTE = 60 * 1000;
// Orders placed in this mock are dated after every seeded one, a minute apart, so the list stays newest first.
const PLACED_FROM = Date.parse('2026-11-23T05:30:00Z');

// Past orders for the list (E02-T10): 22 by default, so it has a second page. Some are from `st_mock_closed`,
// a store that is not a stall, so their stall lookup is `404`.
const HISTORY_STORES = ['st_mock_morning', 'st_mock_lunch', 'st_mock_evening', 'st_mock_dessert', 'st_mock_closed'];
const HISTORY_VARIANTS = { st_mock_morning: 'var_mock_03_2', st_mock_lunch: 'var_mock_06_1', st_mock_evening: 'var_mock_12_1', st_mock_dessert: 'var_mock_25_1', st_mock_closed: 'var_mock_01_1' };
const HISTORY_STATUSES = ['completed', 'completed', 'canceled', 'completed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'on_hold'];
const MOCK_ADDRESS = Object.freeze({ block: 'Block A2', unit: '04.12' });

/** Past order `i`, i days before the first mock order, at 12:00 market time. */
function pastOrder(i) {
  const storeId = HISTORY_STORES[i % HISTORY_STORES.length];
  const variantId = HISTORY_VARIANTS[storeId];
  const quantity = (i % 3) + 1;
  const buyerStatus = HISTORY_STATUSES[i % HISTORY_STATUSES.length];
  const fulfillmentMode = buyerStatus === 'ready_for_pickup' || storeId === 'st_mock_evening' ? 'PICKUP' : 'DELIVERY';
  const paid = ['completed', 'preparing', 'out_for_delivery', 'ready_for_pickup'].includes(buyerStatus);
  return {
    id: `order_mock_past_${i}`,
    displayId: String(900 + i),
    storeId,
    providerId: i % 2 ? 'cod' : 'vietqr_direct',
    total: quantity * MOCK_VARIANTS.get(variantId).amount,
    fulfillmentMode,
    paymentState: buyerStatus === 'canceled' ? 'canceled' : paid ? 'captured' : 'pending_collection',
    buyerStatus,
    lines: [{ variantId, quantity }],
    address: fulfillmentMode === 'DELIVERY' ? MOCK_ADDRESS : null,
    createdAt: new Date(PLACED_FROM - i * 24 * 60 * MINUTE - 30 * MINUTE).toISOString(),
  };
}

/**
 * The orders of one mock instance. `record()` is called by the cart mock's completion.
 * @param {{ history?: number }} [options] how many past orders to seed (default 22)
 * @returns {{ orders: Map<string, object>, record: (order: object) => object }}
 */
export function createOrderBook({ history = 22 } = {}) {
  const orders = new Map();
  let displaySequence = 1040;
  const record = ({ id, storeId, providerId, total, creditTotal = 0, shippingTotal = 0, fulfillmentMode, paymentState = 'pending_collection', buyerStatus = 'awaiting_payment_confirmation', displayId, lines = [], address = null, note = null }) => {
    displaySequence += 1;
    const order = {
      id,
      displayId: displayId ?? String(displaySequence),
      storeId,
      providerId,
      total,
      creditTotal,
      shippingTotal,
      fulfillmentMode,
      paymentState,
      buyerStatus,
      lines,
      address: fulfillmentMode === 'DELIVERY' ? address : null,
      note,
      createdAt: new Date(PLACED_FROM + (displaySequence - 1040) * MINUTE).toISOString(),
    };
    orders.set(id, order);
    return order;
  };
  for (let i = history; i >= 1; i -= 1) {
    const order = pastOrder(i);
    orders.set(order.id, order);
  }
  // Settled orders for the confirmed and cancelled screens.
  record({ id: 'order_mock_paid', displayId: '1001', storeId: 'st_mock_lunch', providerId: 'vietqr_direct', total: 90000, fulfillmentMode: 'DELIVERY', paymentState: 'captured', buyerStatus: 'preparing', lines: [{ variantId: 'var_mock_07_1', quantity: 2 }], address: MOCK_ADDRESS });
  record({ id: 'order_mock_canceled', displayId: '1002', storeId: 'st_mock_lunch', providerId: 'vietqr_direct', total: 45000, fulfillmentMode: 'DELIVERY', paymentState: 'canceled', buyerStatus: 'canceled', lines: [{ variantId: 'var_mock_07_1', quantity: 1 }], address: MOCK_ADDRESS });
  return { orders, record };
}

const rawStatus = (o) => ({ canceled: 'canceled', completed: 'completed', on_hold: 'requires_action' })[o.buyerStatus] ?? 'pending';
const fulfillmentState = (o) => ({ completed: 'delivered', out_for_delivery: 'shipped', ready_for_pickup: 'fulfilled' })[o.buyerStatus] ?? 'not_fulfilled';
const canceledAt = (o) => (o.buyerStatus === 'canceled' ? new Date(Date.parse(o.createdAt) + 30 * MINUTE).toISOString() : null);

const toLine = (orderId) => ({ variantId, quantity }) => {
  const variant = variantOf(variantId);
  // As the backend (ADR-066 D3, D4): `title` is the variant title when there is one; the product name is `productTitle`.
  // Built (backend E08-T20): `id` is the `orderItemId`.
  const id = `${orderId}:${variantId}`;
  return { id, title: variant.variantTitle || variant.title, productTitle: variant.title, variantTitle: variant.variantTitle, thumbnail: null, productId: variant.productId, variantId, quantity, unitPrice: variant.amount, subtotal: variant.amount * quantity };
};

const header = (o) => ({
  id: o.id,
  displayId: o.displayId,
  storeId: o.storeId,
  status: rawStatus(o),
  buyerStatus: o.buyerStatus,
  currencyCode: 'VND',
});
const footer = (o) => ({
  // A wallet-credit order has no payment collection: the buyer read carries no payment object (backend ADR-089 D4).
  payment: o.providerId === null && o.paymentState === null ? null : { providerId: o.providerId, state: o.paymentState },
  fulfillment: { mode: o.fulfillmentMode, state: fulfillmentState(o) },
});
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Asia/Ho_Chi_Minh is UTC+7 all year. */
const MARKET_OFFSET = 7 * HOUR;
/** Store R43 (ADR-096): the start of the day after the 7th calendar day after the delivery day, market time; an ISO instant. */
const returnWindowEnd = (deliveredAt) => new Date(Math.floor((Date.parse(deliveredAt) + MARKET_OFFSET) / DAY) * DAY + 8 * DAY - MARKET_OFFSET).toISOString();
/**
 * Delivery of a completed order, relative to the mock server's clock `at` (the `now` option: e2e passes the page's fixed time, since the mock
 * runs outside the page; the real clock otherwise), so the window is open or closed the same way whenever the mock runs: past order `i` was
 * delivered `6 i` hours ago, except `order_mock_past_9` (10 days ago: its window has closed, as its return request is refused).
 */
const deliveredAtOf = (o, at) => {
  if (o.buyerStatus !== 'completed') return null;
  const match = /^order_mock_past_(\d+)$/.exec(o.id);
  const hoursAgo = match ? (match[1] === '9' ? 240 : Number(match[1]) * 6) : 1;
  return new Date(at - hoursAgo * HOUR).toISOString();
};
const times = (o) => ({ createdAt: o.createdAt, updatedAt: canceledAt(o) ?? o.createdAt, canceledAt: canceledAt(o) });

/** `BuyerOrderListItem`. */
const listItem = (o) => ({ ...header(o), total: o.total, itemCount: o.lines.length, ...footer(o), ...times(o) });

/** `BuyerOrderDetail`; the address's name and phone are fictional and must never be read by the storefront. */
const detail = (o, at) => {
  const deliveredAt = deliveredAtOf(o, at);
  return {
  ...header(o),
  totals: { currencyCode: 'VND', total: o.total, merchandiseSubtotal: o.total, merchandiseDiscount: 0, merchandiseTax: 0, shippingSubtotal: o.shippingTotal ?? 0, shippingDiscount: 0, shippingTax: 0, shippingTotal: o.shippingTotal ?? 0, creditTotal: o.creditTotal },
  items: o.lines.map(toLine(o.id)),
  ...footer(o),
  fulfillment: { ...footer(o).fulfillment, note: o.note ?? null },
  deliveryAddress: o.address
    ? { firstName: 'Mẫu', lastName: 'Nguyễn', company: null, address1: o.address.block, address2: o.address.unit, city: null, province: null, countryCode: 'vn', postalCode: null, phone: '+84900000000' }
    : null,
  ...times(o),
  deliveredAt,
  returnWindowEndsAt: deliveredAt === null ? null : returnWindowEnd(deliveredAt),
  };
};

const isCount = (value, min, max) => /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max;

/** @param {{ book: ReturnType<typeof createOrderBook>, now?: () => Date }} options */
export function orderRoutes({ book, now = () => new Date() }) {
  const find = ({ params, headers }) => {
    if (!bearer(headers)) return { error: failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required') };
    const order = book.orders.get(params.orderId);
    return order ? { order } : { error: failure(404, 'NOT_FOUND', 'Order was not found') };
  };
  return {
    'GET /me/orders': ({ headers, query }) => {
      if (!bearer(headers)) return failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required');
      const page = query.get('page') ?? '0';
      const limit = query.get('limit') ?? '20';
      const status = query.get('status');
      if (!isCount(page, 0, 100000) || !isCount(limit, 1, 50) || (status !== null && !BUYER_STATUSES.includes(status))) return failure(400, 'VALIDATION', 'Invalid order list query');
      const all = [...book.orders.values()].filter((o) => status === null || o.buyerStatus === status).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      const from = Number(page) * Number(limit);
      return { body: { data: all.slice(from, from + Number(limit)).map(listItem), meta: { total: all.length, page: Number(page), limit: Number(limit), cursor: null }, errors: [] } };
    },
    'GET /me/orders/:orderId': (request) => {
      const { order, error } = find(request);
      return error ?? { body: envelope(detail(order, now().getTime())) };
    },
    // Built (E08-T15).
    'GET /orders/:orderId/payment-instructions': (request) => {
      const { order, error } = find(request);
      if (error) return error;
      if (order.providerId !== 'vietqr_direct') return failure(404, 'NOT_FOUND', 'No payment instructions for this order');
      const reference = order.displayId;
      const awaiting = order.paymentState === 'pending_collection';
      return {
        body: envelope({
          orderId: order.id,
          displayId: order.displayId,
          providerId: order.providerId,
          qrPayload: awaiting ? vietQrPayload({ bankBin: MOCK_PAYEE.bankBin, accountNumber: MOCK_PAYEE.accountNumber, amount: order.total, reference }) : null,
          amount: { amount: order.total, currencyCode: 'VND' },
          reference: awaiting ? reference : null,
          payee: awaiting ? { ...MOCK_PAYEE } : null,
          state: order.paymentState,
        }),
      };
    },
  };
}
