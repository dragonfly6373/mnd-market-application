// Order routes for development and tests (ADR-007). Fictional data only.
// - `GET /me/orders/{orderId}` mirrors the BUILT backend (E08-T06-B, `BuyerOrderDetail`): an IAM session
//   only (an API key alone is `403`), `404` for an unknown order.
// - PROVISIONAL `GET /orders/{orderId}/payment-instructions` (backend ADR-060, our R13; E08-T15, E07-T18):
//   `{ orderId, displayId, providerId, qrPayload, amount, reference, payee, state }` for a `vietqr_direct` order,
//   `404` for any other provider; outside `pending_collection`, `qrPayload`, `payee` and `reference` are null.
// Orders come from the cart mock's completion (see carts.mock.js), plus seeded orders in settled states.
// The payee is fictional: bank BIN 970000 is not assigned to a bank, so the code cannot move money.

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

/**
 * The orders of one mock instance. `record()` is called by the cart mock's completion.
 * @returns {{ orders: Map<string, object>, record: (order: object) => object }}
 */
export function createOrderBook() {
  const orders = new Map();
  let displaySequence = 1040;
  const record = ({ id, storeId, providerId, total, fulfillmentMode, paymentState = 'pending_collection', buyerStatus = 'awaiting_payment_confirmation', displayId }) => {
    displaySequence += 1;
    const order = { id, displayId: displayId ?? String(displaySequence), storeId, providerId, total, fulfillmentMode, paymentState, buyerStatus };
    orders.set(id, order);
    return order;
  };
  // Settled orders for the confirmed and cancelled screens.
  record({ id: 'order_mock_paid', displayId: '1001', storeId: 'st_mock_lunch', providerId: 'vietqr_direct', total: 90000, fulfillmentMode: 'DELIVERY', paymentState: 'captured', buyerStatus: 'preparing' });
  record({ id: 'order_mock_canceled', displayId: '1002', storeId: 'st_mock_lunch', providerId: 'vietqr_direct', total: 45000, fulfillmentMode: 'DELIVERY', paymentState: 'canceled', buyerStatus: 'canceled' });
  return { orders, record };
}

const detail = (o) => ({
  id: o.id,
  displayId: o.displayId,
  storeId: o.storeId,
  status: o.buyerStatus === 'canceled' ? 'canceled' : 'pending',
  buyerStatus: o.buyerStatus,
  currencyCode: 'VND',
  totals: { currencyCode: 'VND', total: o.total, merchandiseSubtotal: o.total, merchandiseDiscount: 0, merchandiseTax: 0, shippingSubtotal: 0, shippingDiscount: 0, shippingTax: 0, creditTotal: 0 },
  items: [],
  payment: { providerId: o.providerId, state: o.paymentState },
  fulfillment: { mode: o.fulfillmentMode, state: 'not_fulfilled' },
  deliveryAddress: null,
  createdAt: '2026-11-23T05:30:00Z',
  updatedAt: '2026-11-23T05:30:00Z',
  canceledAt: o.buyerStatus === 'canceled' ? '2026-11-23T06:00:00Z' : null,
});

/** @param {{ book: ReturnType<typeof createOrderBook> }} options */
export function orderRoutes({ book }) {
  const find = ({ params, headers }) => {
    if (!bearer(headers)) return { error: failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required') };
    const order = book.orders.get(params.orderId);
    return order ? { order } : { error: failure(404, 'NOT_FOUND', 'Order was not found') };
  };
  return {
    'GET /me/orders/:orderId': (request) => {
      const { order, error } = find(request);
      return error ?? { body: envelope(detail(order)) };
    },
    // PROVISIONAL (R13).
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
