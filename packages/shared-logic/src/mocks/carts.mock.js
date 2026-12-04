// Cart routes for development and tests (ADR-005). The write routes mirror the BUILT backend (Cart SAD;
// backend E07-T05): guest carts with a once-returned token sent as `X-Cart-Token`, customer carts with the
// buyer's session, line add/change/remove, the claim, and checkout preparation, reset, and completion with its
// replay (E07-T20), and the read with `items`, `totals` and `paymentMethods` that `GET /carts/{cartId}`,
// `GET /carts/current` and the claim return, a completed cart staying readable with `paymentMethods: []`, and
// checkout refusing a provider the cart does not offer with `409` (Cart SAD §14; backend ADR-056, E07-T21);
// `PUT /carts/{cartId}/fulfillment`, `fulfillment` on the read, a stall cart's totals incomplete with
// `fulfillment_missing` until it is set, a mode the stall no longer offers refused at checkout, and the claim
// merge (backend ADR-058, E07-T22); the stall rules of backend E07-T19: a stall not taking orders refused on add,
// on a quantity increase, and at checkout preparation and completion, a guest cart refused at checkout, and only
// `cod` and `vietqr_direct`. Refusals carry the additive `reason` of backend ADR-069 (E07-T24, our R21): a guest cart at checkout is
// `403 VALIDATION_ERROR` `signInRequired`, and every cart `409` is `DOMAIN_CONFLICT` with its reason.
// Promotion codes (backend ADR-081, E07-T27; counting by ADR-079, E05-T12): `PUT|DELETE /carts/{cartId}/promotion-code`
// answering `{code, applied, totals}`; the refusals carry `errors[0].reason`; the stored code is NOT on the cart read; the discount
// is re-checked at every totals computation (`GIAM10` needs a subtotal of 50.000 đ, so removing a line silently drops it); a
// single-use code is spent when the order is placed, and `DUALUOT` is taken by another buyer first (completion `409`
// `promotionUsageLimitReached`, the cart stays open). Fictional codes only.
// State lives in the closure of each createStorefrontMockFetch() call. Fictional data only.
import { toMarketTime } from '../utils/time-slot.js';
import { MOCK_BOOKING_VARIANT, courtSlot } from './booking.mock.js';
import { MOCK_STALLS, MOCK_VARIANTS, isOpen } from './listings.mock.js';
import { MOCK_REWARD_CODE } from './surveys.mock.js';

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message, reason) => ({ status, body: { data: null, meta: null, errors: [{ code, message, ...(reason ? { reason } : {}) }] } });
const withKey = (handler) => (request) =>
  /^pk_\S+$/.test(request.headers.get('X-API-Key') ?? '') ? handler(request) : failure(401, 'UNAUTHORIZED', 'A publishable key is required');
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');
const isId = (value) => typeof value === 'string' && value.trim() !== '';
const fieldFailure = (fields) => ({ status: 400, body: { data: null, meta: null, errors: Object.entries(fields).map(([field, message]) => ({ code: 'VALIDATION', message, field })) } });
const PAYMENT_METHODS = ['cod', 'vietqr_direct'];
const PROMOTION_CODE_MAX = 64;
/** The mock wallet's opening balance (ADR-031). */
export const MOCK_WALLET_BALANCE = 200000;
const MOCK_WALLET_BONUS = 50000;
/** Mock promotion codes: `percent` off the merchandise from `minimum`; `refusal` is the reason a PUT gets; `singleUse` is spent at placement. */
export const MOCK_PROMOTION_CODES = Object.freeze({
  GIAM10: { percent: 10, minimum: 50000 },
  [MOCK_REWARD_CODE]: { percent: 10, minimum: 0, singleUse: true },
  DUALUOT: { percent: 10, minimum: 0, singleUse: true, takenAtCheckout: true },
  HETLUOT: { refusal: 'promotionUsageLimitReached' },
  HETHAN: { refusal: 'promotionNotActive' },
  HETNGANSACH: { refusal: 'promotionBudgetReached' },
  KHONGAPDUNG: { refusal: 'promotionNotApplicable' },
  UUDAI: { refusal: 'betterDiscountApplied' },
});
// The bookable variant of booking.mock.js (its lookup is R35, built), held with a `slotId` of `res_mock_court`.
// The read carries the BUILT `booking {slotId, resourceId, startsAt, endsAt, holdExpiresAt}` on its line, `null` on the
// others (backend E07-T25, ADR-075 D6). The hold lasts 15 minutes from the add (backend ADR-075 D6).
export const BOOKING_HOLD_MS = 15 * 60 * 1000;
const variantOf = (id) => MOCK_VARIANTS.get(id) ?? (id === MOCK_BOOKING_VARIANT.variantId ? MOCK_BOOKING_VARIANT : undefined);
// ADR-058 D2: block and unit at most 64 characters, no control characters; the note may hold line breaks.
const ADDRESS_MAX = 64;
const isControl = (ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f;
const CONTROL = { test: (value) => [...value].some(isControl) };
const NOTE_CONTROL = { test: (value) => [...value].some((ch) => isControl(ch) && ch !== '\n' && ch !== '\r') };
const addressPartError = (value) => {
  if (!isId(value)) return 'must not be blank';
  if (value.trim().length > ADDRESS_MAX || CONTROL.test(value)) return `size must be at most ${ADDRESS_MAX}, without control characters`;
  return null;
};

/**
 * @param {{ now?: () => Date, orders?: { record: (order: object) => object }, paymentMethods?: string[] }} [options]
 *   the server clock, for the stall rule; the order book that completion writes to (orders.mock.js); the
 *   providers every open cart offers (default `cod`, `vietqr_direct`)
 */
// Backend ADR-093 (store E07-T32): a stall's flat self-delivery fee in VND (the stall profile does not carry it). Pickup is free;
// a stall not listed here delivers free of charge.
const SELF_DELIVERY_FEES = Object.freeze({ st_mock_dessert: 10000 });
const deliveryFee = (cart) => (cart.fulfillment?.mode === 'SELF_DELIVERY' ? (SELF_DELIVERY_FEES[cart.storeId] ?? 0) : 0);

export function cartRoutes({ now = () => new Date(), orders = null, paymentMethods = PAYMENT_METHODS, walletBalance = MOCK_WALLET_BALANCE } = {}) {
  // ADR-031: one customer wallet (whole VND); a cart's `credit` is its hold, spent at completion.
  const wallet = { balance: walletBalance };
  // Store R44 (ADR-098): the wallet movements, newest first. Seeded: a bonus, an adjustment and, per past order, a spend or a refund
  // (24 rows, so the list pages at 20); a spend at completion is added on top. `orderDisplayId` is read from the order book.
  const SEED_FROM = now().getTime();
  const transactions = [
    { type: 'ADJUSTMENT', amount: 20000, balanceKind: 'REGULAR', orderId: null },
    { type: 'BONUS', amount: 50000, balanceKind: 'BONUS', orderId: null },
    ...Array.from({ length: 22 }, (_, i) => (i % 3 === 0 ? { type: 'REFUND', amount: 15000 + i * 1000, balanceKind: 'REGULAR', orderId: `order_mock_past_${i + 1}` } : { type: 'SPEND', amount: -(10000 + i * 1000), balanceKind: null, orderId: `order_mock_past_${i + 1}` })),
  ].map((row, i, all) => ({ id: `wtx_mock_${all.length - i}`, currencyCode: 'VND', ...row, createdAt: new Date(SEED_FROM - (i + 1) * 3 * 3600 * 1000).toISOString() }));
  const recordSpend = (orderId, amount) => {
    if (amount > 0) transactions.unshift({ id: `wtx_mock_live_${transactions.length}`, type: 'SPEND', amount: -amount, currencyCode: 'VND', balanceKind: null, orderId, createdAt: now().toISOString() });
  };
  const carts = new Map();
  let sequence = 0;
  const spent = new Set();

  const create = ({ storeId, regionId, salesChannelId }, customerId) => {
    sequence += 1;
    const cart = { id: `cart_mock_${sequence}`, customerId, storeId, regionId, salesChannelId, token: customerId ? null : `tok_mock_${sequence}_${Math.random().toString(36).slice(2)}`, lines: [], completedAt: null, fulfillment: null, attempt: null, promo: null, credit: 0, orderId: null };
    carts.set(cart.id, cart);
    return cart;
  };
  const header = (c) => ({ id: c.id, customerId: c.customerId, storeId: c.storeId, regionId: c.regionId, salesChannelId: c.salesChannelId, currencyCode: 'VND', email: null, locale: 'vi', completedAt: c.completedAt });
  /** Why the cart's code gives no discount now (the backend's refusal reason), or null while it applies. */
  const promoReason = (c, subtotal) => {
    const def = c.promo ? MOCK_PROMOTION_CODES[c.promo] : null;
    if (!def) return null;
    if (def.refusal) return def.refusal;
    if (spent.has(c.promo)) return 'promotionUsageLimitReached';
    return subtotal < def.minimum ? 'promotionNotApplicable' : null;
  };
  /** The discount of the cart's code now: 0 once it no longer applies (the backend checks it at every recalculation). */
  const promoDiscount = (c, subtotal) => {
    const def = c.promo ? MOCK_PROMOTION_CODES[c.promo] : null;
    return def && !promoReason(c, subtotal) ? Math.floor((subtotal * def.percent) / 100) : 0;
  };
  const totals = (c) => {
    const subtotal = c.lines.reduce((sum, l) => sum + l.quantity * variantOf(l.variantId).amount, 0);
    const discount = promoDiscount(c, subtotal);
    // Backend ADR-081 D6 (E07-T30): a code that stops applying stays on the cart with its reason until the buyer removes it.
    c.promoReason = promoReason(c, subtotal);
    // ADR-058 D4: a stall cart's totals are complete once its fulfillment is set (no carrier quote needed).
    const fee = deliveryFee(c);
    const incompleteReasons = c.lines.length === 0 ? ['empty_cart'] : c.fulfillment ? [] : ['fulfillment_missing'];
    // Backend E07-T04: the credit is clamped when the cart shrinks (and removed at zero).
    c.credit = Math.min(c.credit, subtotal - discount + fee);
    return { cartId: c.id, currencyCode: 'VND', currencyPrecision: 0, merchandiseSubtotal: subtotal, merchandiseDiscount: discount, merchandiseTax: 0, shippingSubtotal: fee, shippingDiscount: 0, shippingTax: 0, shippingTotal: fee, creditTotal: c.credit, total: subtotal - discount + fee - c.credit, totalsComplete: incompleteReasons.length === 0, incompleteReasons };
  };
  /** A line of the read (Cart SAD §14; ADR-056 D2): `title` is the variant title, else the product title. */
  const item = (l) => {
    const v = variantOf(l.variantId);
    // Backend E07-T25 (ADR-075 D6): `booking {slotId, resourceId, startsAt, endsAt, holdExpiresAt}` on a booking line, `null` on any other.
    const booking = l.slot ? { slotId: l.slot.slotId, resourceId: 'res_mock_court', startsAt: l.slot.startsAt, endsAt: l.slot.endsAt, holdExpiresAt: l.slot.holdExpiresAt } : null;
    return { id: l.id, productId: v.productId, variantId: v.variantId, title: v.variantTitle ?? v.title, productTitle: v.title, variantTitle: v.variantTitle, thumbnail: null, quantity: l.quantity, unitPrice: v.amount, subtotal: l.quantity * v.amount, currencyCode: 'VND', booking };
  };
  /** A line mutation's answer, `CartLineItemResponse` (Cart SAD; E07-T05). */
  const line = (c, l) => {
    const { id, productId, variantId, title, quantity, unitPrice, currencyCode } = item(l);
    return { id, cartId: c.id, productId, variantId, title, quantity, unitPrice, currencyCode };
  };
  // Backend ADR-077 (E07-T26): a cart with a booking line does not offer cash, whatever else it holds.
  const offered = (c) => (c.lines.some((l) => l.slot) ? paymentMethods.filter((id) => id !== 'cod') : paymentMethods);
  const detail = (c) => ({ ...header(c), items: c.lines.map(item), totals: totals(c), paymentMethods: c.completedAt ? [] : offered(c), fulfillment: c.fulfillment ? { ...c.fulfillment, fee: deliveryFee(c) } : null, promotionCode: c.promo, promotionCodeApplied: c.promo !== null && c.promoReason === null, promotionCodeReason: c.promo ? c.promoReason : null });
  const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
  /**
   * Booking rules at checkout (ADR-017 D6, D9; backend E17-T12 reasons): a started slot is closed (`slotClosed`) and a
   * lapsed hold is gone (`holdLapsed`); a live hold is renewed for 15 minutes on prepare. Cash is refused first, before
   * the offered-provider check, with `422` `bookingPrepaidOnly` (`prepaidOnly`; backend ADR-069, ADR-077 D2).
   */
  const bookingRefusal = (cart, { renew }) => {
    const held = cart.lines.filter((l) => l.slot);
    if (held.length === 0) return null;
    const at = now().getTime();
    if (held.some((l) => at >= Date.parse(l.slot.startsAt))) return failure(409, 'DOMAIN_CONFLICT', 'The slot has started', 'slotClosed');
    if (held.some((l) => at >= Date.parse(l.slot.holdExpiresAt))) return failure(409, 'DOMAIN_CONFLICT', 'The hold has lapsed', 'holdLapsed');
    if (renew) for (const l of held) l.slot.holdExpiresAt = iso(at + BOOKING_HOLD_MS);
    return null;
  };
  const prepaidOnly = (cart, providerId) => (providerId === 'cod' && cart.lines.some((l) => l.slot) ? failure(422, 'UNPROCESSABLE_ENTITY', 'A booking is paid in advance', 'bookingPrepaidOnly') : null);
  const scopeOk = (b) => isId(b?.storeId) && isId(b?.regionId) && isId(b?.salesChannelId);

  /** The cart, if this request may use it: the guest token for a guest cart, a session for a customer cart. */
  const access = ({ params, headers }, { read = false } = {}) => {
    const cart = carts.get(params.cartId);
    if (!cart) return { error: failure(404, 'NOT_FOUND', 'Cart was not found') };
    if (cart.token ? headers.get('X-Cart-Token') !== cart.token : !bearer(headers)) return { error: failure(404, 'NOT_FOUND', 'Cart was not found') };
    if (cart.completedAt && !read) return { error: failure(409, 'DOMAIN_CONFLICT', 'Completed carts cannot be changed', 'cartCompleted') };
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
    // R41 (backend E21-T04): the buyer's open carts, at most one per store (the newest), newest first; no lines or totals.
    'GET /me/carts': ({ headers }) => {
      if (!bearer(headers)) return failure(headers.get('X-API-Key') ? 403 : 401, 'UNAUTHORIZED', 'Sign in required');
      const newestPerStore = new Map();
      for (const c of [...carts.values()].reverse()) if (c.customerId && !c.completedAt && !newestPerStore.has(c.storeId)) newestPerStore.set(c.storeId, c);
      return { body: envelope([...newestPerStore.values()].map((c) => ({ id: c.id, storeId: c.storeId, itemCount: c.lines.reduce((sum, l) => sum + l.quantity, 0), updatedAt: '2026-12-03T12:00:00Z' }))) };
    },
    'GET /carts/current': ({ query, headers }) => {
      if (!bearer(headers)) return failure(401, 'UNAUTHORIZED', 'Sign in required');
      const found = [...carts.values()].reverse().find((c) => !c.completedAt && c.customerId === query.get('customerId') && c.storeId === query.get('storeId') && c.regionId === query.get('regionId') && c.salesChannelId === query.get('salesChannelId'));
      return found ? { body: envelope(detail(found)) } : failure(404, 'NOT_FOUND', 'No active cart was found');
    },
    // PROVISIONAL read (backend ADR-056 D1–D5, ADR-058 D5–D6).
    'GET /carts/:cartId': withKey((request) => {
      const { cart, error } = access(request, { read: true });
      if (error) return error;
      return { body: envelope(detail(cart)) };
    }),
    // PROVISIONAL (backend ADR-058 D1–D3).
    'PUT /carts/:cartId/fulfillment': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      const { mode, address, note } = request.body ?? {};
      const stall = MOCK_STALLS.find((s) => s.storeId === cart.storeId);
      const errors = {};
      if (!stall.modes.includes(mode)) errors.mode = 'mode must be one of the stall fulfillment modes';
      if (mode === 'SELF_DELIVERY') {
        const block = addressPartError(address?.block);
        const unit = addressPartError(address?.unit);
        if (block) errors['address.block'] = block;
        if (unit) errors['address.unit'] = unit;
      }
      if (mode === 'PICKUP' && address != null) errors.address = 'must be null for PICKUP';
      if (note != null && (typeof note !== 'string' || note.trim().length > 500 || NOTE_CONTROL.test(note))) errors.note = 'size must be at most 500';
      if (Object.keys(errors).length) return fieldFailure(errors);
      cart.fulfillment = { mode, address: mode === 'SELF_DELIVERY' ? { block: address.block.trim(), unit: address.unit.trim() } : null, note: typeof note === 'string' && note.trim() ? note.trim() : null };
      return { body: envelope({ ...cart.fulfillment, fee: deliveryFee(cart) }) };
    }),
    'POST /carts/:cartId/checkout': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      const providerId = request.body?.providerId;
      if (!isId(providerId)) return fieldFailure({ providerId: 'must not be blank' });
      // Cart SAD §14 (E07-T21): a provider outside the cart's `paymentMethods` is refused (logged providerNotOffered).
      const prepaidRefused = prepaidOnly(cart, providerId);
      if (prepaidRefused) return prepaidRefused;
      if (!offered(cart).includes(providerId)) return failure(409, 'DOMAIN_CONFLICT', 'The payment provider is not offered for this cart', 'providerNotOffered');
      if (cart.token) return failure(403, 'VALIDATION_ERROR', 'Sign in to check out from this stall', 'signInRequired');
      const stall = MOCK_STALLS.find((s) => s.storeId === cart.storeId);
      if (!isOpen(stall, toMarketTime(now()))) return failure(409, 'DOMAIN_CONFLICT', 'The stall is not taking orders now (closed)', 'stallNotOperating');
      const bookingRefused = bookingRefusal(cart, { renew: true });
      if (bookingRefused) return bookingRefused;
      const t = totals(cart);
      if (!t.totalsComplete) return failure(409, 'DOMAIN_CONFLICT', `Cart totals are incomplete: ${t.incompleteReasons.join(', ')}`, 'incompleteTotals');
      if (!stall.modes.includes(cart.fulfillment.mode)) return failure(409, 'DOMAIN_CONFLICT', 'The stall no longer offers this fulfillment mode; choose another one', 'fulfillmentModeUnavailable');
      // E07-T04: prepare renews the hold; a balance that is gone meanwhile refuses it.
      if (cart.credit > wallet.balance) return failure(409, 'DOMAIN_CONFLICT', 'The wallet credit is no longer available', 'walletCreditUnavailable');
      if (t.total <= 0) return failure(409, 'DOMAIN_CONFLICT', 'The cart has no payable balance', 'noPayableBalance');
      if (cart.attempt && (cart.attempt.providerId !== providerId || cart.attempt.total !== t.total)) return failure(409, 'DOMAIN_CONFLICT', 'The checkout attempt no longer matches', cart.attempt.providerId !== providerId ? 'providerChanged' : 'totalChanged');
      sequence += 1;
      cart.attempt ??= { providerId, total: t.total, sessionId: `ps_mock_${sequence}` };
      return { body: envelope({ operationId: `checkout_${cart.id}`, cartId: cart.id, storeId: cart.storeId, customerId: cart.customerId, totals: t, paymentSession: { id: cart.attempt.sessionId, providerId, amount: t.total, currencyCode: 'VND', status: 'pending' } }) };
    }),
    'POST /carts/:cartId/checkout/reset': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      cart.attempt = null;
      cart.credit = 0; // E07-T04: reset releases the hold and removes the credit line
      return { body: envelope({ cartId: cart.id, reset: true }) };
    }),
    // Built (backend ADR-089 D3, store run 37): the whole cart paid with credit, no body, no prepare; a repeat replays.
    'POST /carts/:cartId/checkout/complete-with-credit': withKey(({ params, headers }) => {
      const cart = carts.get(params.cartId);
      if (!cart || (cart.token ? headers.get('X-Cart-Token') !== cart.token : !bearer(headers))) return failure(404, 'NOT_FOUND', 'Cart was not found');
      const result = (replayed) => ({ body: envelope({ cartId: cart.id, orderId: cart.orderId, operationId: cart.orderId, status: 'pending', currencyCode: 'VND', replayed }) });
      if (cart.orderId) return result(true);
      if (cart.credit <= 0) return failure(409, 'DOMAIN_CONFLICT', 'The cart has no wallet credit', 'walletCreditRequired');
      const free = totals(cart);
      if (free.total > 0) return failure(409, 'DOMAIN_CONFLICT', 'The wallet credit does not cover the total', 'walletCreditPartial');
      if (!free.totalsComplete) return failure(409, 'DOMAIN_CONFLICT', `Cart totals are incomplete: ${free.incompleteReasons.join(', ')}`, 'incompleteTotals');
      const stall = MOCK_STALLS.find((s) => s.storeId === cart.storeId);
      if (!isOpen(stall, toMarketTime(now()))) return failure(409, 'DOMAIN_CONFLICT', 'The stall is not taking orders now (closed)', 'stallNotOperating');
      if (!stall.modes.includes(cart.fulfillment.mode)) return failure(409, 'DOMAIN_CONFLICT', 'The stall no longer offers this fulfillment mode; choose another one', 'fulfillmentModeUnavailable');
      const bookingRefused = bookingRefusal(cart, { renew: true });
      if (bookingRefused) return bookingRefused;
      if (cart.credit > wallet.balance) return failure(409, 'DOMAIN_CONFLICT', 'The wallet credit is no longer available', 'walletCreditUnavailable');
      const creditTotal = cart.credit;
      wallet.balance -= creditTotal;
      cart.orderId = `order_mock_${cart.id.slice(10)}`;
      recordSpend(cart.orderId, creditTotal);
      cart.completedAt = new Date(0).toISOString();
      orders?.record({
        id: cart.orderId,
        storeId: cart.storeId,
        providerId: null,
        total: creditTotal,
        creditTotal,
        // A normal pending order with no payment collection (backend ADR-089 D4).
        paymentState: null,
        buyerStatus: 'preparing',
        fulfillmentMode: cart.fulfillment.mode === 'PICKUP' ? 'PICKUP' : 'DELIVERY',
        lines: cart.lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
        address: cart.fulfillment.address,
        note: cart.fulfillment.note,
        shippingTotal: deliveryFee(cart),
      });
      return result(false);
    }),
    // Built (E07-T20): authorizes an offline session and creates the order; a completed cart replays.
    'POST /carts/:cartId/checkout/complete': withKey(({ params, headers, body }) => {
      const cart = carts.get(params.cartId);
      if (!cart || (cart.token ? headers.get('X-Cart-Token') !== cart.token : !bearer(headers))) return failure(404, 'NOT_FOUND', 'Cart was not found');
      const result = (replayed) => ({ body: envelope({ cartId: cart.id, orderId: cart.orderId, operationId: cart.orderId, orderStatus: 'pending', currencyCode: 'VND', replayed }) });
      if (cart.orderId) return result(true);
      if (!cart.attempt) return failure(409, 'DOMAIN_CONFLICT', 'Checkout is not prepared', 'attemptEnded');
      if (cart.attempt.sessionId !== null && body?.sessionId !== cart.attempt.sessionId) return failure(404, 'sessionNotInCheckout', 'Payment session not found');
      // Backend E07-T19, ADR-058 D7: checked again at completion.
      if (cart.token) return failure(403, 'VALIDATION_ERROR', 'Sign in to check out from this stall', 'signInRequired');
      const stall = MOCK_STALLS.find((s) => s.storeId === cart.storeId);
      if (!isOpen(stall, toMarketTime(now()))) return failure(409, 'DOMAIN_CONFLICT', 'The stall is not taking orders now (closed)', 'stallNotOperating');
      if (!stall.modes.includes(cart.fulfillment.mode)) return failure(409, 'DOMAIN_CONFLICT', 'The stall no longer offers this fulfillment mode; choose another one', 'fulfillmentModeUnavailable');
      const bookingRefused = bookingRefusal(cart, { renew: false });
      if (bookingRefused) return bookingRefused;
      // E07-T04: a lapsed or released hold refuses the whole placement; the buyer applies the credit again.
      if (cart.credit > wallet.balance) {
        cart.attempt = null;
        return failure(409, 'DOMAIN_CONFLICT', 'The wallet credit is no longer available', 'walletCreditUnavailable');
      }
      // Backend ADR-079 D6: the use is reserved here; another buyer took the last one first, so the order is not created.
      if (cart.promo && MOCK_PROMOTION_CODES[cart.promo]?.takenAtCheckout && !spent.has(cart.promo)) {
        spent.add(cart.promo);
        cart.attempt = null;
        return failure(409, 'DOMAIN_CONFLICT', 'The promotion code has no uses left', 'promotionUsageLimitReached');
      }
      if (cart.promo && MOCK_PROMOTION_CODES[cart.promo]?.singleUse && totals(cart).merchandiseDiscount > 0) spent.add(cart.promo);
      wallet.balance -= cart.credit;
      cart.orderId = `order_mock_${cart.id.slice(10)}`;
      recordSpend(cart.orderId, cart.credit);
      cart.completedAt = new Date(0).toISOString();
      orders?.record({
        id: cart.orderId,
        storeId: cart.storeId,
        providerId: cart.attempt.providerId,
        total: cart.attempt.total,
        fulfillmentMode: cart.fulfillment.mode === 'PICKUP' ? 'PICKUP' : 'DELIVERY',
        lines: cart.lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
        address: cart.fulfillment.address,
        note: cart.fulfillment.note,
        shippingTotal: deliveryFee(cart),
      });
      return result(false);
    }),
    'POST /carts/:cartId/line-items': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      const { variantId, quantity, slotId } = request.body ?? {};
      const variant = variantOf(variantId);
      if (!variant || !Number.isSafeInteger(quantity) || quantity < 1) return failure(400, 'VALIDATION', 'A known variantId and a positive quantity are required');
      const bookable = variant === MOCK_BOOKING_VARIANT;
      if (slotId && !bookable) return failure(400, 'VALIDATION', 'slotId is only for a bookable variant', 'slotOnOrdinaryVariant');
      if (bookable && !slotId) return failure(400, 'VALIDATION', 'A bookable variant needs a slotId', 'slotRequired');
      const stall = MOCK_STALLS.find((s) => s.id === variant.stallId);
      if (stall.storeId !== cart.storeId) return failure(400, 'VALIDATION', 'The variant is not sold by this cart’s store');
      // PROVISIONAL: backend E07-T19's rule (Cart SAD §12).
      if (!isOpen(stall, toMarketTime(now()))) return failure(409, 'DOMAIN_CONFLICT', 'The stall is not taking orders now (closed)', 'stallNotOperating');
      let slot;
      if (bookable) {
        // A guest cart cannot hold a slot (backend ADR-043): it could not merge at the claim.
        if (cart.token) return failure(409, 'DOMAIN_CONFLICT', 'A guest cart cannot hold a booking line', 'bookingLineNotMergeable');
        const found = courtSlot(slotId, now().getTime());
        if (!found) return failure(404, 'NOT_FOUND', 'The slot was not found', 'slotNotFound');
        if (found.remaining < quantity) return failure(409, 'DOMAIN_CONFLICT', 'The slot has no room for this quantity', 'slotFull');
        slot = { slotId, remaining: found.remaining, startsAt: new Date(found.startsAt).toISOString().replace('.000Z', 'Z'), endsAt: new Date(found.endsAt).toISOString().replace('.000Z', 'Z'), holdExpiresAt: new Date(now().getTime() + BOOKING_HOLD_MS).toISOString().replace('.000Z', 'Z') };
      }
      const existing = cart.lines.find((l) => l.variantId === variantId && (l.slot?.slotId ?? null) === (slotId ?? null));
      if (existing) existing.quantity += quantity;
      else cart.lines.push({ id: `li_mock_${cart.id.slice(10)}_${cart.lines.length + 1}_${variantId}`, variantId, quantity, ...(slot ? { slot } : {}) });
      return { body: envelope(line(cart, existing ?? cart.lines.at(-1))) };
    }),
    'PATCH /carts/:cartId/line-items/:lineItemId': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      const target = cart.lines.find((l) => l.id === request.params.lineItemId);
      const quantity = request.body?.quantity;
      if (!target) return failure(404, 'NOT_FOUND', 'Line item was not found');
      if (!Number.isSafeInteger(quantity) || quantity < 1) return failure(400, 'VALIDATION', 'quantity must be positive');
      // Backend E07-T19 (`CartStallRules.requireOperatingForLine`): an increase needs the stall to be taking orders.
      const stall = MOCK_STALLS.find((s) => s.storeId === cart.storeId);
      if (quantity > target.quantity && stall && !isOpen(stall, toMarketTime(now()))) return failure(409, 'DOMAIN_CONFLICT', 'The stall is not taking orders now (closed)', 'stallNotOperating');
      if (target.slot) {
        // The backend adjusts the hold; the slot's places and the hold's life bound a change (E17-T12 reasons).
        if (now().getTime() >= Date.parse(target.slot.holdExpiresAt)) return failure(409, 'DOMAIN_CONFLICT', 'The hold has lapsed', 'holdLapsed');
        if (quantity > target.slot.remaining) return failure(409, 'DOMAIN_CONFLICT', 'The slot has no room for this quantity', 'slotFull');
      }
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
    'PUT /carts/:cartId/promotion-code': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      const code = typeof request.body?.code === 'string' ? request.body.code.trim() : '';
      if (!code || code.length > PROMOTION_CODE_MAX) return failure(400, 'VALIDATION_ERROR', 'The promotion code must be 1 to 64 characters');
      const def = MOCK_PROMOTION_CODES[code];
      if (!def) return failure(400, 'VALIDATION_ERROR', 'No such promotion code', 'promotionCodeNotFound');
      const subtotal = totals(cart).merchandiseSubtotal;
      if (def.refusal) return failure(409, 'DOMAIN_CONFLICT', 'The promotion code is not accepted', def.refusal);
      if (spent.has(code)) return failure(409, 'DOMAIN_CONFLICT', 'The promotion code has no uses left', 'promotionUsageLimitReached');
      if (subtotal < def.minimum) return failure(409, 'DOMAIN_CONFLICT', 'The promotion code does not apply to this cart', 'promotionNotApplicable');
      cart.promo = code;
      return { body: envelope({ code, applied: true, totals: totals(cart) }) };
    }),
    'DELETE /carts/:cartId/promotion-code': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      cart.promo = null;
      return { body: envelope({ code: null, applied: false, totals: totals(cart) }) };
    }),
    // Built (store-api E07-T31, backend ADR-089 D2): the signed-in customer's balance; available = balance minus live holds.
    'GET /me/wallet': ({ headers }) => {
      if (!bearer(headers)) return failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required');
      const holding = [...carts.values()].filter((c) => c.customerId && !c.completedAt && c.credit > 0);
      const held = holding.reduce((sum, c) => sum + c.credit, 0);
      // Store R45: the earliest expiry of the live holds (a PUT takes a 15-minute hold), null without one.
      const heldUntil = holding.map((c) => c.creditHeldUntil).filter(Boolean).sort()[0] ?? null;
      return { body: envelope({ customerId: 'cus_mock', currencyCode: 'VND', balance: wallet.balance, regularBalance: Math.max(0, wallet.balance - MOCK_WALLET_BONUS), bonusBalance: Math.min(wallet.balance, MOCK_WALLET_BONUS), heldAmount: held, heldUntil, availableAmount: wallet.balance - held }) };
    },
    // Built (store E07-T37, ADR-098; R44): `GET /me/wallet/transactions?page=&limit=`, newest first, `meta {total, page, limit}`.
    'GET /me/wallet/transactions': ({ headers, query }) => {
      if (!bearer(headers)) return failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required');
      const page = query.get('page') ?? '0';
      const limit = query.get('limit') ?? '20';
      if (!/^\d+$/.test(page) || Number(page) > 100000 || !/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 50) return failure(400, 'VALIDATION_ERROR', 'page or limit is out of range');
      const from = Number(page) * Number(limit);
      const data = transactions.slice(from, from + Number(limit)).map((row) => ({ ...row, orderDisplayId: row.orderId ? (orders?.orders?.get(row.orderId)?.displayId ?? null) : null }));
      return { body: { data, meta: { total: transactions.length, page: Number(page), limit: Number(limit) }, errors: [] } };
    },
    // E07-T04 (note 2026-12-04-cart-wallet-credit.md): the credit hold of a signed-in cart, whole VND, up to the payable total.
    'PUT /carts/:cartId/wallet-credit': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      const amount = request.body?.amount;
      if (typeof amount !== 'number' || !Number.isInteger(amount) || amount <= 0) return fieldFailure({ amount: 'must be a positive whole amount' });
      if (cart.token) return failure(409, 'DOMAIN_CONFLICT', 'Wallet credit needs a signed-in account', 'walletNeedsAccount');
      const previous = cart.credit;
      cart.credit = 0;
      const payable = totals(cart).total;
      const refusal = amount > payable ? 'walletCreditExceedsTotal' : amount > wallet.balance ? 'walletCreditUnavailable' : null;
      if (refusal) {
        cart.credit = previous; // a refusal changes nothing
        return failure(409, 'DOMAIN_CONFLICT', 'The wallet credit is refused', refusal);
      }
      cart.credit = amount;
      cart.creditHeldUntil = new Date(now().getTime() + 15 * 60 * 1000).toISOString();
      return { body: envelope(totals(cart)) };
    }),
    'DELETE /carts/:cartId/wallet-credit': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      cart.credit = 0;
      return { body: envelope(totals(cart)) };
    }),
    // Cart SAD: the totals computed again (a promotion code that stopped applying loses its discount).
    'POST /carts/:cartId/recalculate': withKey((request) => {
      const { cart, error } = access(request);
      if (error) return error;
      return { body: envelope(totals(cart)) };
    }),
    'POST /carts/:cartId/claim': withKey(({ params, headers, body }) => {
      const guest = carts.get(params.cartId);
      if (!bearer(headers)) return failure(401, 'UNAUTHORIZED', 'Sign in required');
      if (!guest || !guest.token || headers.get('X-Cart-Token') !== guest.token) return failure(404, 'NOT_FOUND', 'Cart was not found');
      if (!isId(body?.customerId)) return failure(400, 'VALIDATION', 'customerId is required');
      const target = [...carts.values()].find((c) => c !== guest && !c.completedAt && c.customerId === body.customerId && c.storeId === guest.storeId && c.regionId === guest.regionId && c.salesChannelId === guest.salesChannelId);
      guest.token = null;
      // ADR-058 D10: the guest's details replace the target's (they are the latest), and are dropped when the
      // stall no longer offers their mode.
      if (target && guest.fulfillment) target.fulfillment = guest.fulfillment;
      const kept = target ?? guest;
      if (kept.fulfillment && !MOCK_STALLS.find((s) => s.storeId === kept.storeId).modes.includes(kept.fulfillment.mode)) kept.fulfillment = null;
      if (!target) {
        guest.customerId = body.customerId;
        return { body: envelope(detail(guest)) };
      }
      for (const l of guest.lines) {
        const same = target.lines.find((t) => t.variantId === l.variantId);
        if (same) same.quantity += l.quantity;
        else target.lines.push({ ...l, id: `${l.id}_m` });
      }
      guest.completedAt = new Date(0).toISOString();
      return { body: envelope(detail(target)) };
    }),
  };
}
