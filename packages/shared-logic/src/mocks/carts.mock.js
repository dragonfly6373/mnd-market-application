// Cart routes for development and tests (ADR-005). The write routes mirror the BUILT backend (Cart SAD;
// backend E07-T05): guest carts with a once-returned token sent as `X-Cart-Token`, customer carts with the
// buyer's session, line add/change/remove, the claim, and checkout preparation, reset, and completion with its
// replay (E07-T20). PROVISIONAL parts:
// - the read `GET /carts/{cartId}` with `items` and `totals` (R10, MARKET-REQ-2026-11-24-cart-read-lines);
// - `PUT /carts/{cartId}/fulfillment`, and `fulfillment` and `paymentMethods` on the read (R12,
//   MARKET-REQ-2026-11-24-stall-checkout-details), with `409 fulfillmentRequired` at checkout;
// - the stall rules of approved backend E07-T19: `409 stallNotOperating` on add and at checkout, `403
//   signInRequired` for a guest cart at checkout, and only `cod` and `vietqr_direct`.
// State lives in the closure of each createStorefrontMockFetch() call. Fictional data only.
import { toMarketTime } from '../utils/time-slot.js';
import { MOCK_STALLS, MOCK_VARIANTS, isOpen } from './listings.mock.js';

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });
const withKey = (handler) => (request) =>
  /^pk_\S+$/.test(request.headers.get('X-API-Key') ?? '') ? handler(request) : failure(401, 'UNAUTHORIZED', 'A publishable key is required');
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');
const isId = (value) => typeof value === 'string' && value.trim() !== '';
const fieldFailure = (fields) => ({ status: 400, body: { data: null, meta: null, errors: Object.entries(fields).map(([field, message]) => ({ code: 'VALIDATION', message, field })) } });
const PAYMENT_METHODS = ['cod', 'vietqr_direct'];

/** @param {{ now?: () => Date }} [options] the server clock, for the stall rule */
export function cartRoutes({ now = () => new Date() } = {}) {
  const carts = new Map();
  let sequence = 0;

  const create = ({ storeId, regionId, salesChannelId }, customerId) => {
    sequence += 1;
    const cart = { id: `cart_mock_${sequence}`, customerId, storeId, regionId, salesChannelId, token: customerId ? null : `tok_mock_${sequence}_${Math.random().toString(36).slice(2)}`, lines: [], completedAt: null, fulfillment: null, attempt: null, orderId: null };
    carts.set(cart.id, cart);
    return cart;
  };
  const header = (c) => ({ id: c.id, customerId: c.customerId, storeId: c.storeId, regionId: c.regionId, salesChannelId: c.salesChannelId, currencyCode: 'VND', email: null, locale: 'vi', completedAt: c.completedAt });
  const totals = (c) => {
    const subtotal = c.lines.reduce((sum, l) => sum + l.quantity * MOCK_VARIANTS.get(l.variantId).amount, 0);
    return { cartId: c.id, currencyCode: 'VND', currencyPrecision: 0, merchandiseSubtotal: subtotal, merchandiseDiscount: 0, merchandiseTax: 0, shippingSubtotal: 0, shippingDiscount: 0, shippingTax: 0, creditTotal: 0, total: subtotal, totalsComplete: c.lines.length > 0, incompleteReasons: c.lines.length ? [] : ['empty_cart'] };
  };
  const line = (c, l) => {
    const v = MOCK_VARIANTS.get(l.variantId);
    return { id: l.id, cartId: c.id, productId: v.productId, variantId: v.variantId, title: v.title, variantTitle: v.variantTitle, thumbnail: null, quantity: l.quantity, unitPrice: v.amount, currencyCode: 'VND' };
  };
  const scopeOk = (b) => isId(b?.storeId) && isId(b?.regionId) && isId(b?.salesChannelId);

  /** The cart, if this request may use it: the guest token for a guest cart, a session for a customer cart. */
  const access = ({ params, headers }) => {
    const cart = carts.get(params.cartId);
    if (!cart) return { error: failure(404, 'NOT_FOUND', 'Cart was not found') };
    if (cart.token ? headers.get('X-Cart-Token') !== cart.token : !bearer(headers)) return { error: failure(404, 'NOT_FOUND', 'Cart was not found') };
    if (cart.completedAt) return { error: failure(409, 'cartCompleted', 'Cart is completed') };
    return { cart };
  };

  return {
    'POST /carts/guest': withKey(({ body }) => {
      if (!scopeOk(body)) return failure(400, 'VALIDATION', 'storeId, regionId and salesChannelId are required');
      const cart = create(body, null);
      return { body: envelope({ cart: header(cart), accessToken: cart.token }) };
    }),
    'POST /carts': ({ body, headers }) => {
      if (!bearer(headers)) return failure(401, 'UNAUTHORIZED', 'Sign in required');
      if (!scopeOk(body) || !isId(body.customerId)) return failure(400, 'VALIDATION', 'customerId and the cart scope are required');
      return { body: envelope(header(create(body, body.customerId))) };
    },
    'GET /carts/current': ({ query, headers }) => {
      if (!bearer(headers)) return failure(401, 'UNAUTHORIZED', 'Sign in required');
      const found = [...carts.values()].reverse().find((c) => !c.completedAt && c.customerId === query.get('customerId') && c.storeId === query.get('storeId') && c.regionId === query.get('regionId') && c.salesChannelId === query.get('salesChannelId'));
      return found ? { body: envelope(header(found)) } : failure(404, 'NOT_FOUND', 'No active cart was found');
    },
    // PROVISIONAL read (R10).
    'GET /carts/:cartId': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      return { body: envelope({ ...header(cart), items: cart.lines.map((l) => line(cart, l)), totals: totals(cart), fulfillment: cart.fulfillment, paymentMethods: PAYMENT_METHODS }) };
    }),
    // PROVISIONAL (R12).
    'PUT /carts/:cartId/fulfillment': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      const { mode, address, note } = request.body ?? {};
      const stall = MOCK_STALLS.find((s) => s.storeId === cart.storeId);
      const errors = {};
      if (!stall.modes.includes(mode)) errors.mode = 'mode must be one of the stall fulfillment modes';
      if (mode === 'SELF_DELIVERY') {
        if (!isId(address?.block)) errors['address.block'] = 'must not be blank';
        if (!isId(address?.unit)) errors['address.unit'] = 'must not be blank';
      }
      if (note !== undefined && (typeof note !== 'string' || note.length > 500)) errors.note = 'size must be at most 500';
      if (Object.keys(errors).length) return fieldFailure(errors);
      cart.fulfillment = { mode, address: mode === 'SELF_DELIVERY' ? { block: address.block.trim(), unit: address.unit.trim() } : null, note: typeof note === 'string' && note.trim() ? note.trim() : null };
      return { body: envelope(cart.fulfillment) };
    }),
    'POST /carts/:cartId/checkout': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      const providerId = request.body?.providerId;
      if (!PAYMENT_METHODS.includes(providerId)) return fieldFailure({ providerId: 'unsupported payment provider' });
      if (cart.token) return failure(403, 'signInRequired', 'Sign in to check out a stall cart');
      const stall = MOCK_STALLS.find((s) => s.storeId === cart.storeId);
      if (!isOpen(stall, toMarketTime(now()))) return failure(409, 'stallNotOperating', 'The stall is not operating now');
      const t = totals(cart);
      if (!t.totalsComplete) return { status: 409, body: { data: null, meta: { incompleteReasons: t.incompleteReasons }, errors: [{ code: 'incompleteTotals', message: 'Totals are incomplete' }] } };
      if (!cart.fulfillment) return failure(409, 'fulfillmentRequired', 'Choose delivery or pickup first');
      if (cart.attempt && (cart.attempt.providerId !== providerId || cart.attempt.total !== t.total)) return failure(409, 'checkoutChanged', 'The checkout attempt no longer matches');
      sequence += 1;
      cart.attempt ??= { providerId, total: t.total, sessionId: `ps_mock_${sequence}` };
      return { body: envelope({ operationId: `checkout_${cart.id}`, cartId: cart.id, storeId: cart.storeId, customerId: cart.customerId, totals: t, paymentSession: { id: cart.attempt.sessionId, providerId, amount: t.total, currencyCode: 'VND', status: 'pending' } }) };
    }),
    'POST /carts/:cartId/checkout/reset': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      cart.attempt = null;
      return { body: envelope({ cartId: cart.id, reset: true }) };
    }),
    // Built (E07-T20): authorizes an offline session and creates the order; a completed cart replays.
    'POST /carts/:cartId/checkout/complete': withKey(({ params, headers, body }) => {
      const cart = carts.get(params.cartId);
      if (!cart || (cart.token ? headers.get('X-Cart-Token') !== cart.token : !bearer(headers))) return failure(404, 'NOT_FOUND', 'Cart was not found');
      const result = (replayed) => ({ body: envelope({ cartId: cart.id, orderId: cart.orderId, operationId: cart.orderId, orderStatus: 'pending', currencyCode: 'VND', replayed }) });
      if (cart.orderId) return result(true);
      if (!cart.attempt) return failure(409, 'notPrepared', 'Checkout is not prepared');
      if (body?.sessionId !== cart.attempt.sessionId) return failure(404, 'sessionNotInCheckout', 'Payment session not found');
      cart.orderId = `order_mock_${cart.id.slice(10)}`;
      cart.completedAt = new Date(0).toISOString();
      return result(false);
    }),
    'POST /carts/:cartId/line-items': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      const { variantId, quantity } = request.body ?? {};
      const variant = MOCK_VARIANTS.get(variantId);
      if (!variant || !Number.isSafeInteger(quantity) || quantity < 1) return failure(400, 'VALIDATION', 'A known variantId and a positive quantity are required');
      const stall = MOCK_STALLS.find((s) => s.id === variant.stallId);
      if (stall.storeId !== cart.storeId) return failure(400, 'VALIDATION', 'The variant is not sold by this cart’s store');
      // PROVISIONAL: backend E07-T19's rule (Cart SAD §12).
      if (!isOpen(stall, toMarketTime(now()))) return failure(409, 'stallNotOperating', 'The stall is not operating now');
      const existing = cart.lines.find((l) => l.variantId === variantId);
      if (existing) existing.quantity += quantity;
      else cart.lines.push({ id: `li_mock_${cart.id.slice(10)}_${cart.lines.length + 1}_${variantId}`, variantId, quantity });
      return { body: envelope(line(cart, existing ?? cart.lines.at(-1))) };
    }),
    'PATCH /carts/:cartId/line-items/:lineItemId': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      const target = cart.lines.find((l) => l.id === request.params.lineItemId);
      const quantity = request.body?.quantity;
      if (!target) return failure(404, 'NOT_FOUND', 'Line item was not found');
      if (!Number.isSafeInteger(quantity) || quantity < 1) return failure(400, 'VALIDATION', 'quantity must be positive');
      target.quantity = quantity;
      return { body: envelope(line(cart, target)) };
    }),
    'DELETE /carts/:cartId/line-items/:lineItemId': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      const index = cart.lines.findIndex((l) => l.id === request.params.lineItemId);
      if (index < 0) return failure(404, 'NOT_FOUND', 'Line item was not found');
      cart.lines.splice(index, 1);
      return { body: envelope(totals(cart)) };
    }),
    'POST /carts/:cartId/claim': withKey(({ params, headers, body }) => {
      const guest = carts.get(params.cartId);
      if (!bearer(headers)) return failure(401, 'UNAUTHORIZED', 'Sign in required');
      if (!guest || !guest.token || headers.get('X-Cart-Token') !== guest.token) return failure(404, 'NOT_FOUND', 'Cart was not found');
      if (!isId(body?.customerId)) return failure(400, 'VALIDATION', 'customerId is required');
      const target = [...carts.values()].find((c) => c !== guest && !c.completedAt && c.customerId === body.customerId && c.storeId === guest.storeId && c.regionId === guest.regionId && c.salesChannelId === guest.salesChannelId);
      guest.token = null;
      if (target && !target.fulfillment) target.fulfillment = guest.fulfillment;
      if (!target) {
        guest.customerId = body.customerId;
        return { body: envelope(header(guest)) };
      }
      for (const l of guest.lines) {
        const same = target.lines.find((t) => t.variantId === l.variantId);
        if (same) same.quantity += l.quantity;
        else target.lines.push({ ...l, id: `${l.id}_m` });
      }
      guest.completedAt = new Date(0).toISOString();
      return { body: envelope(header(target)) };
    }),
  };
}
