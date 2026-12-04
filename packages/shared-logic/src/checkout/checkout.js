// Web checkout (ADR-006; Storefront SAD §4 J5, §7). Order of calls: save the buyer's details on the cart →
// prepare checkout with the payment method → complete into an order.
// - Built (Cart SAD §9, §13; backend E07-T20): `POST /carts/{id}/checkout` `{providerId}` → snapshot with
//   `paymentSession.id`; `POST …/checkout/reset`; `POST …/checkout/complete` `{sessionId}` → `{orderId, replayed}`.
//   Its other `409`s (incomplete totals, a changed attempt) share one code, so the cart read tells them apart.
// - Built (Cart SAD §14; backend ADR-056 D4, E07-T21): the cart read's `paymentMethods`, from the resolver checkout
//   uses, so checkout refuses any other provider with `409` (no code of its own). We offer that list only (ADR-011).
// - Built (backend ADR-058, E07-T22, our R12): `PUT /carts/{id}/fulfillment` `{mode, address {block, unit}, note}`;
//   until it is set, the totals list `fulfillment_missing`; a stall's `paymentMethods` narrowed to `cod`,
//   `vietqr_direct`. Built (backend E07-T19): a guest stall cart and a stall not taking orders are refused.
// - Built (backend ADR-069, E07-T24, our R21): every refusal carries an additive `reason` on its error entry:
//   `403` `signInRequired`; `409` `stallNotOperating`, `fulfillmentModeUnavailable`, `fulfillmentNotSupported`,
//   `providerNotOffered`, `incompleteTotals` (read `GET /carts/{id}` for `totals.incompleteReasons`),
//   `totalChanged`, `providerChanged`, `attemptEnded` (reset, then prepare again), `noPayableBalance`,
//   `alreadyPaid`, `alreadyCompleted`, `cartCompleted`. The client never parses a message.
// - Booking (ADR-017 D6, D9; backend ADR-069, E17-T12): a cart that holds a slot is prepaid only: the cart read does not
//   offer cash for it (backend ADR-077), and a refusal `422` `bookingPrepaidOnly` is still handled if it arrives; `409` `slotFull`, `slotClosed`,
//   `slotNotFound` (the slot is gone) and `holdLapsed` send the buyer back to the cart to choose another time.
// - Promotion code (backend ADR-079 D6, ADR-081; our ADR-021): completion may refuse `409` `promotionUsageLimitReached`; the cart stays open.
// - Wallet credit (backend E07-T04; our ADR-031 D6): prepare and completion may refuse `409` `walletCreditUnavailable` (a lapsed hold); the buyer applies the credit again.
// - Full credit (backend ADR-089 D3, store run 37; our ADR-031 D8): a cart whose net total is 0 is placed by ONE call,
//   `POST …/checkout/complete-with-credit` (no body, no prepare, no `/checkout`, no session), answering `{orderId, replayed}`;
//   `409` `walletCreditRequired` / `walletCreditPartial` mean the credit no longer matches the total (CheckoutProblem.WALLET_CHANGED).
// The address and note are the buyer's personal data: never logged or stored, only sent (SAD §12).
import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { BookingProblem, bookingKeys, bookingReasonProblem } from '../booking/booking.js';
import { CART_TOKEN_HEADER, cartKeys, fetchCart, isStallNotOperating } from '../carts/carts.js';
import { PromotionReason, recalculateCart } from '../promotions/promotions.js';
import { WalletReason, walletKeys } from '../wallet/wallet.js';
import { useCartStore } from '../stores/cart-store.js';

export const PaymentMethod = Object.freeze({ COD: 'cod', VIETQR: 'vietqr_direct' });
export const NOTE_MAX_LENGTH = 500;
/** Backend ADR-058 D2: block and unit are at most 64 characters each. */
export const ADDRESS_MAX_LENGTH = 64;

/** Why an order was not placed, beyond field errors. */
export const CheckoutProblem = Object.freeze({
  SIGN_IN_REQUIRED: 'sign-in-required',
  STALL_NOT_OPERATING: 'stall-not-operating',
  CART_CHANGED: 'cart-changed',
  DETAILS_REQUIRED: 'details-required',
  /** A booking cart cannot be paid on receipt (`bookingPrepaidOnly`). */
  BOOKING_PREPAID_ONLY: 'booking-prepaid-only',
  /** A held slot is full, closed or gone (`slotFull`, `slotClosed`, `slotNotFound`). */
  SLOT_UNAVAILABLE: 'slot-unavailable',
  /** The hold on a slot ran out (`holdLapsed`). */
  HOLD_LAPSED: 'hold-lapsed',
  /** The last use of the promotion code was taken first (`409` `promotionUsageLimitReached`, backend ADR-079 D6): the cart stays open without the discount. */
  PROMOTION_USAGE_LIMIT: 'promotion-usage-limit',
  /** A survey reward code (`SR...`) is bound to another customer (`409` `surveyRewardBoundToAnotherCustomer`, backend E05-T13). */
  SURVEY_REWARD_BOUND: 'survey-reward-bound',
  /** A guest placed an order with a survey reward code (`surveyRewardNeedsAccount`): sign in, then place the order again. */
  SURVEY_REWARD_NEEDS_ACCOUNT: 'survey-reward-needs-account',
  /** The wallet hold lapsed or the balance went (`409` `walletCreditUnavailable`, ADR-031 D6): apply the credit again. */
  WALLET_UNAVAILABLE: 'wallet-unavailable',
  /** The credit does not match the total at placement (`409` `walletCreditRequired`, `walletCreditPartial`, backend ADR-089 D6): refresh, choose again. */
  WALLET_CHANGED: 'wallet-changed',
  INVALID: 'invalid',
  FAILED: 'failed',
});

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * The methods to offer for a cart read by toCart(): the backend's list, in its order, and none when it lists none
 * (ADR-011 D1, superseding ADR-006 D3's fallback): checkout would refuse any other. The built read already leaves
 * cash out of a cart that holds a slot (backend ADR-077, E07-T26; ADR-017 D6), so nothing is filtered here.
 */
export const offeredPaymentMethods = (cart) => cart?.paymentMethods ?? [];

/**
 * The form's values → the R12 body, plus client-side checks (Vietnamese copy keyed like backend fields).
 * @returns {{ body: object, fieldErrors: Record<string, string> }}
 */
export function toCheckoutDetails({ mode, block, unit, note, paymentMethod }, { modes = [], paymentMethods = [], fullCredit = false } = {}) {
  const fieldErrors = {};
  if (!modes.includes(mode)) fieldErrors.mode = 'Chọn cách nhận món.';
  const address = mode === 'SELF_DELIVERY' ? { block: text(block), unit: text(unit) } : null;
  if (address && !address.block) fieldErrors['address.block'] = 'Nhập block hoặc toà nhà.';
  else if (address && address.block.length > ADDRESS_MAX_LENGTH) fieldErrors['address.block'] = `Block hoặc toà nhà tối đa ${ADDRESS_MAX_LENGTH} ký tự.`;
  if (address && !address.unit) fieldErrors['address.unit'] = 'Nhập số căn hộ.';
  else if (address && address.unit.length > ADDRESS_MAX_LENGTH) fieldErrors['address.unit'] = `Số căn hộ tối đa ${ADDRESS_MAX_LENGTH} ký tự.`;
  const cleanNote = text(note);
  if (cleanNote.length > NOTE_MAX_LENGTH) fieldErrors.note = `Ghi chú tối đa ${NOTE_MAX_LENGTH} ký tự.`;
  // A cart the wallet credit covers in full has no payment step (ADR-031 D8).
  if (!fullCredit && !paymentMethods.includes(paymentMethod)) fieldErrors.providerId = 'Chọn cách thanh toán.';
  return { body: { mode, ...(address ? { address } : {}), ...(cleanNote ? { note: cleanNote } : {}) }, fieldErrors };
}

const headersFor = (entry) => (entry.guestToken ? { [CART_TOKEN_HEADER]: entry.guestToken } : undefined);
const cartPath = (entry) => `/carts/${encodeURIComponent(entry.cartId)}`;

/** True when the refusal names `name` as its `reason` (backend ADR-069 D3) or its code. */
const refused = (error, name) => Boolean(error?.hasReason?.(name));
/** A changed or ended earlier attempt: a reset clears it (backend ADR-069 D3). */
const ATTEMPT_REASONS = ['totalChanged', 'providerChanged', 'attemptEnded'];
const staleAttempt = (error) => ATTEMPT_REASONS.some((name) => refused(error, name));

/** Why the totals stop checkout, as a problem; reasons stay internal, never shown raw. */
class IncompleteCart extends Error {
  constructor(reasons) {
    super('The cart totals are incomplete');
    this.reasons = reasons;
  }
}

/** A reset released the wallet hold the buyer had applied (backend E07-T04): they must apply it again before ordering. */
class WalletLapsed extends Error {
  constructor() {
    super('The wallet credit was released');
  }
}

/** The cart no longer offers the chosen provider (Cart SAD §14: checkout refuses it with `409`). */
class ProviderNotOffered extends Error {
  constructor() {
    super('The cart does not offer this payment provider');
  }
}

/** The amount to pay is not the one the buyer was shown (the stall's delivery fee or a price changed): re-read the cart (ADR-093). */
class TotalChanged extends Error {
  constructor() {
    super('The total differs from the one shown');
  }
}

/** The completion route: with a session after prepare, or with the credit alone (no body, backend ADR-089 D3). */
const completionRoute = (entry, fullCredit) => `${cartPath(entry)}/checkout/${fullCredit ? 'complete-with-credit' : 'complete'}`;

/** The fee of a saved fulfillment (backend ADR-093): only self-delivery has one. */
const feeOf = (fulfillment) => (fulfillment?.mode === 'SELF_DELIVERY' && Number.isSafeInteger(fulfillment.fee) ? fulfillment.fee : 0);

async function prepare(apiClient, entry, providerId) {
  const { data } = await apiClient.post(`${cartPath(entry)}/checkout`, { providerId }, { headers: headersFor(entry) });
  const sessionId = text(data?.paymentSession?.id);
  if (!sessionId) throw new Error('The checkout snapshot has no payment session');
  return { sessionId, total: Number.isSafeInteger(data?.totals?.total) ? data.totals.total : null };
}

/**
 * Places the order for a stall's cart (ADR-006 D6): save the details, prepare (a changed earlier attempt is
 * reset once), then complete; a network failure in completion is retried with the same session, which the
 * backend replays into the same order. On success the stall's cart is forgotten (D7).
 * @returns {Promise<{ ok: true, orderId: string } | { ok: false, problem: string, fieldErrors?: object, error?: unknown }>}
 */
export async function placeOrder(apiClient, { stallId, entry, details, providerId, creditTotal = 0, shown = null, completionAttempts = 3 }) {
  try {
    const saved = (await apiClient.put(`${cartPath(entry)}/fulfillment`, details, { headers: headersFor(entry) }))?.data;
    // `shown` is `{ fee, total }` as the buyer saw them. The fee only becomes known once the mode is saved, so a fee the
    // buyer has not seen stops here: the cart is re-read and the buyer confirms the new total (backend ADR-093).
    const fee = feeOf(saved);
    if (shown && Number.isSafeInteger(shown.fee) && fee !== shown.fee) throw new TotalChanged();
    // A cart the credit covers in full has no provider: skip prepare entirely (backend ADR-089 D3).
    const fullCredit = !providerId && creditTotal > 0;
    let sessionId = null;
    // With credit applied the totals are net of it and the hold may move, so only a cash total is compared.
    const checkTotal = (prepared) => {
      if (shown && Number.isSafeInteger(shown.total) && creditTotal === 0 && prepared.total !== null && prepared.total !== shown.total) throw new TotalChanged();
    };
    try {
      if (!fullCredit) {
        const prepared = await prepare(apiClient, entry, providerId);
        sessionId = prepared.sessionId;
        checkTotal(prepared);
      }
    } catch (error) {
      if (refused(error, 'incompleteTotals')) {
        // The statement carries no list: the cart read does (backend ADR-069 D5).
        const cart = await fetchCart(apiClient, entry);
        throw new IncompleteCart(cart?.totals?.incompleteReasons ?? []);
      }
      if (!staleAttempt(error)) throw error;
      await apiClient.post(`${cartPath(entry)}/checkout/reset`, {}, { headers: headersFor(entry) });
      // The reset also removed the credit line: never place the order at the full price without the buyer's say (ADR-031 D6).
      if (creditTotal > 0) throw new WalletLapsed();
      const prepared = await prepare(apiClient, entry, providerId);
      sessionId = prepared.sessionId;
      checkTotal(prepared);
    }
    let lastError;
    for (let attempt = 0; attempt < completionAttempts; attempt += 1) {
      try {
        const { data } = await apiClient.post(completionRoute(entry, fullCredit), fullCredit ? undefined : { sessionId }, { headers: headersFor(entry) });
        useCartStore.getState().forgetCart(stallId);
        return { ok: true, orderId: data.orderId };
      } catch (error) {
        lastError = error;
        if (error?.kind !== ErrorKind.NETWORK) break;
      }
    }
    throw lastError;
  } catch (error) {
    const result = toCheckoutProblem(error);
    if (result.problem === CheckoutProblem.PROMOTION_USAGE_LIMIT) {
      // The code is spent: have the backend check the cart again so the next read shows the totals and the code's reason
      // without the discount (the refusal leaves the cart open). A failed re-check is left to the next read.
      await recalculateCart(apiClient, entry).catch(() => null);
    }
    return { ok: false, ...result };
  }
}

// Buyer-facing copy for the backend's field errors (its messages may be English); unknown fields keep theirs.
const BACKEND_FIELD_COPY = Object.freeze({
  mode: 'Gian hàng không nhận cách này. Chọn cách nhận món khác.',
  'address.block': 'Kiểm tra lại block hoặc toà nhà.',
  'address.unit': 'Kiểm tra lại số căn hộ.',
  note: `Ghi chú tối đa ${NOTE_MAX_LENGTH} ký tự.`,
  providerId: 'Gian hàng không nhận cách thanh toán này.',
});
const MODE_UNAVAILABLE = 'Gian hàng không còn nhận cách này. Chọn cách nhận món khác.';
const PROVIDER_NOT_OFFERED = 'Gian hàng không còn nhận cách thanh toán này. Chọn cách khác.';

/** A failure → `{ problem, fieldErrors, error }` for the form (ADR-006 D8). */
export function toCheckoutProblem(error) {
  if (error instanceof TotalChanged) return { problem: CheckoutProblem.CART_CHANGED };
  if (error instanceof IncompleteCart) return { problem: error.reasons.includes('fulfillment_missing') ? CheckoutProblem.DETAILS_REQUIRED : CheckoutProblem.CART_CHANGED };
  if (error instanceof WalletLapsed) return { problem: CheckoutProblem.WALLET_UNAVAILABLE };
  if (error instanceof ProviderNotOffered || refused(error, 'providerNotOffered')) return { problem: CheckoutProblem.INVALID, fieldErrors: { providerId: PROVIDER_NOT_OFFERED } };
  if (refused(error, 'signInRequired')) return { problem: CheckoutProblem.SIGN_IN_REQUIRED };
  const booking = bookingReasonProblem(error);
  if (booking === BookingProblem.PREPAID_ONLY) return { problem: CheckoutProblem.BOOKING_PREPAID_ONLY };
  if (booking === BookingProblem.HOLD_LAPSED) return { problem: CheckoutProblem.HOLD_LAPSED };
  if (booking === BookingProblem.SLOT_FULL || booking === BookingProblem.SLOT_CLOSED || booking === BookingProblem.NOT_FOUND) return { problem: CheckoutProblem.SLOT_UNAVAILABLE };
  if (isStallNotOperating(error)) return { problem: CheckoutProblem.STALL_NOT_OPERATING };
  if (refused(error, PromotionReason.USAGE_LIMIT_REACHED)) return { problem: CheckoutProblem.PROMOTION_USAGE_LIMIT };
  if (refused(error, WalletReason.CREDIT_UNAVAILABLE)) return { problem: CheckoutProblem.WALLET_UNAVAILABLE };
  if (refused(error, WalletReason.CREDIT_REQUIRED) || refused(error, WalletReason.CREDIT_PARTIAL)) return { problem: CheckoutProblem.WALLET_CHANGED };
  if (refused(error, PromotionReason.SURVEY_REWARD_BOUND)) return { problem: CheckoutProblem.SURVEY_REWARD_BOUND };
  if (refused(error, PromotionReason.SURVEY_REWARD_NEEDS_ACCOUNT)) return { problem: CheckoutProblem.SURVEY_REWARD_NEEDS_ACCOUNT };
  if (refused(error, 'fulfillmentModeUnavailable') || refused(error, 'fulfillmentNotSupported')) return { problem: CheckoutProblem.INVALID, fieldErrors: { mode: MODE_UNAVAILABLE } };
  if (error?.kind === ErrorKind.CONFLICT) return { problem: CheckoutProblem.CART_CHANGED, error };
  const fieldErrors = Object.fromEntries(Object.entries(error?.kind === ErrorKind.VALIDATION ? error.fieldErrors : {}).map(([field, message]) => [field, BACKEND_FIELD_COPY[field] ?? message]));
  if (Object.keys(fieldErrors).length) return { problem: CheckoutProblem.INVALID, fieldErrors };
  return { problem: CheckoutProblem.FAILED, error };
}

/**
 * The checkout submit for one stall cart: one run at a time (ADR-006 D6), with the outcome for the form.
 * @returns {{ submit: (args: { details: object, providerId: string }) => Promise<{ ok: boolean, orderId?: string, problem?: string }>,
 *   pending: boolean, outcome: object|null }}
 */
export function useCheckout({ stallId, entry }) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const running = useRef(false);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState(null);

  const submit = useCallback(
    async ({ details, providerId, creditTotal = 0, shown = null }) => {
      if (running.current) return { ok: false, problem: 'busy' };
      running.current = true;
      setPending(true);
      setOutcome(null);
      try {
        const result = await placeOrder(apiClient, { stallId, entry, details, providerId, creditTotal, shown });
        await queryClient.invalidateQueries({ queryKey: cartKeys.detail(entry.cartId) });
        queryClient.invalidateQueries({ queryKey: walletKeys.all }); // holds and the spend change the available balance
        if (!result.ok) {
          setOutcome(result);
          // A slot that is gone changes what is open: the next picker reads the availability again (ADR-017 D9, D11).
          if (result.problem === CheckoutProblem.SLOT_UNAVAILABLE || result.problem === CheckoutProblem.HOLD_LAPSED) queryClient.invalidateQueries({ queryKey: bookingKeys.all });
        }
        return result;
      } finally {
        running.current = false;
        setPending(false);
      }
    },
    [apiClient, queryClient, stallId, entry],
  );

  return { submit, pending, outcome };
}
