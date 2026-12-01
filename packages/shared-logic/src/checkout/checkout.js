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
// - PROVISIONAL (our R21, not answered): the built refusals carry their reason only in the message: a guest cart is
//   `403 VALIDATION_ERROR`, and a closed stall, a mode the stall no longer offers, a provider not offered,
//   incomplete totals and a changed attempt are all `409 DOMAIN_CONFLICT`. Until a `reason` arrives, a `403` on a
//   guest cart means sign in, and a `409` without a reason is explained by reading the cart, then the stall.
// The address and note are the buyer's personal data: never logged or stored, only sent (SAD §12).
import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { CART_TOKEN_HEADER, StallNotOperatingError, cartKeys, checkStall, fetchCart, isStallNotOperating, isUnexplainedConflict } from '../carts/carts.js';
import { fetchStall } from '../stalls/stalls.js';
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
  INVALID: 'invalid',
  FAILED: 'failed',
});

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * The methods to offer for a cart read by toCart(): exactly the backend's list, in its order, and none when it
 * lists none (ADR-011 D1, superseding ADR-006 D3's fallback): checkout would refuse any other.
 */
export const offeredPaymentMethods = (cart) => cart?.paymentMethods ?? [];

/**
 * The form's values → the R12 body, plus client-side checks (Vietnamese copy keyed like backend fields).
 * @returns {{ body: object, fieldErrors: Record<string, string> }}
 */
export function toCheckoutDetails({ mode, block, unit, note, paymentMethod }, { modes = [], paymentMethods = [] } = {}) {
  const fieldErrors = {};
  if (!modes.includes(mode)) fieldErrors.mode = 'Chọn cách nhận món.';
  const address = mode === 'SELF_DELIVERY' ? { block: text(block), unit: text(unit) } : null;
  if (address && !address.block) fieldErrors['address.block'] = 'Nhập block hoặc toà nhà.';
  else if (address && address.block.length > ADDRESS_MAX_LENGTH) fieldErrors['address.block'] = `Block hoặc toà nhà tối đa ${ADDRESS_MAX_LENGTH} ký tự.`;
  if (address && !address.unit) fieldErrors['address.unit'] = 'Nhập số căn hộ.';
  else if (address && address.unit.length > ADDRESS_MAX_LENGTH) fieldErrors['address.unit'] = `Số căn hộ tối đa ${ADDRESS_MAX_LENGTH} ký tự.`;
  const cleanNote = text(note);
  if (cleanNote.length > NOTE_MAX_LENGTH) fieldErrors.note = `Ghi chú tối đa ${NOTE_MAX_LENGTH} ký tự.`;
  if (!paymentMethods.includes(paymentMethod)) fieldErrors.providerId = 'Chọn cách thanh toán.';
  return { body: { mode, ...(address ? { address } : {}), ...(cleanNote ? { note: cleanNote } : {}) }, fieldErrors };
}

const headersFor = (entry) => (entry.guestToken ? { [CART_TOKEN_HEADER]: entry.guestToken } : undefined);
const cartPath = (entry) => `/carts/${encodeURIComponent(entry.cartId)}`;

/** True when the refusal names `name` as its code or its reason (our R21). */
const refused = (error, name) => Boolean(error?.hasReason?.(name));
const NAMED_CONFLICTS = ['stallNotOperating', 'fulfillmentModeUnavailable', 'cartCompleted'];
/**
 * A `409` without a name of its own: incomplete totals, a provider not offered, or a changed earlier attempt, and,
 * until our R21 is answered, a closed stall or a withdrawn mode too.
 */
const unnamedConflict = (error) => isUnexplainedConflict(error) && !NAMED_CONFLICTS.some((name) => refused(error, name));

/** PROVISIONAL (our R21): a guest stall cart refused at checkout (backend ADR-048 D7), told apart by its guest token. */
class SignInRequired extends Error {
  constructor(cause) {
    super('Sign in to check out from this stall', { cause });
  }
}
const signInRefusal = (error, entry) => (error?.kind === ErrorKind.FORBIDDEN && entry.guestToken && !refused(error, 'signInRequired') ? new SignInRequired(error) : error);

/** The stall no longer offers the cart's fulfillment mode (backend ADR-058 D7; told apart per our R21). */
class ModeUnavailable extends Error {
  constructor() {
    super('The stall no longer offers this fulfillment mode');
  }
}

/** PROVISIONAL (our R21): the stall's side of an unnamed `409`: closed or gone, or no longer offering the cart's mode. */
async function stallRefusal(apiClient, stallId, cart, cause) {
  const { closed, stall } = await checkStall(() => fetchStall(apiClient, stallId));
  if (closed) return new StallNotOperatingError(cause);
  if (stall && cart?.fulfillment && !stall.fulfillmentModes.includes(cart.fulfillment.mode)) return new ModeUnavailable();
  return null;
}

/** Why the totals stop checkout, as a problem; reasons stay internal, never shown raw. */
class IncompleteCart extends Error {
  constructor(reasons) {
    super('The cart totals are incomplete');
    this.reasons = reasons;
  }
}

/** The cart no longer offers the chosen provider (Cart SAD §14: checkout refuses it with `409`). */
class ProviderNotOffered extends Error {
  constructor() {
    super('The cart does not offer this payment provider');
  }
}

async function prepare(apiClient, entry, providerId) {
  const { data } = await apiClient.post(`${cartPath(entry)}/checkout`, { providerId }, { headers: headersFor(entry) });
  const sessionId = text(data?.paymentSession?.id);
  if (!sessionId) throw new Error('The checkout snapshot has no payment session');
  return sessionId;
}

/**
 * Places the order for a stall's cart (ADR-006 D6): save the details, prepare (a changed earlier attempt is
 * reset once), then complete; a network failure in completion is retried with the same session, which the
 * backend replays into the same order. On success the stall's cart is forgotten (D7).
 * @returns {Promise<{ ok: true, orderId: string } | { ok: false, problem: string, fieldErrors?: object, error?: unknown }>}
 */
export async function placeOrder(apiClient, { stallId, entry, details, providerId, completionAttempts = 3 }) {
  try {
    await apiClient.put(`${cartPath(entry)}/fulfillment`, details, { headers: headersFor(entry) });
    let sessionId;
    try {
      sessionId = await prepare(apiClient, entry, providerId);
    } catch (error) {
      if (!unnamedConflict(error)) throw signInRefusal(error, entry);
      // Incomplete totals and a provider the cart no longer offers cannot be reset away (the cart read tells,
      // ADR-056 D3, D4), nor can a closed stall or a withdrawn mode (the stall profile tells, R21); a changed
      // attempt can. A completed cart stays a conflict.
      const cart = await fetchCart(apiClient, entry);
      if (cart?.completed) throw error;
      if (cart && !cart.totals.complete) throw new IncompleteCart(cart.totals.incompleteReasons);
      if (cart && !cart.paymentMethods.includes(providerId)) throw new ProviderNotOffered();
      const refusal = await stallRefusal(apiClient, stallId, cart, error);
      if (refusal) throw refusal;
      await apiClient.post(`${cartPath(entry)}/checkout/reset`, {}, { headers: headersFor(entry) });
      sessionId = await prepare(apiClient, entry, providerId);
    }
    let lastError;
    for (let attempt = 0; attempt < completionAttempts; attempt += 1) {
      try {
        const { data } = await apiClient.post(`${cartPath(entry)}/checkout/complete`, { sessionId }, { headers: headersFor(entry) });
        useCartStore.getState().forgetCart(stallId);
        return { ok: true, orderId: data.orderId };
      } catch (error) {
        lastError = error;
        if (error?.kind !== ErrorKind.NETWORK) break;
      }
    }
    // The stall may close, or withdraw the mode, between preparing and completing (both are checked again there).
    if (unnamedConflict(lastError)) throw (await stallRefusal(apiClient, stallId, await fetchCart(apiClient, entry).catch(() => null), lastError)) ?? lastError;
    throw signInRefusal(lastError, entry);
  } catch (error) {
    return { ok: false, ...toCheckoutProblem(error) };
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
  if (error instanceof IncompleteCart) return { problem: error.reasons.includes('fulfillment_missing') ? CheckoutProblem.DETAILS_REQUIRED : CheckoutProblem.CART_CHANGED };
  if (error instanceof ProviderNotOffered) return { problem: CheckoutProblem.INVALID, fieldErrors: { providerId: PROVIDER_NOT_OFFERED } };
  if (error instanceof SignInRequired || refused(error, 'signInRequired')) return { problem: CheckoutProblem.SIGN_IN_REQUIRED };
  if (isStallNotOperating(error)) return { problem: CheckoutProblem.STALL_NOT_OPERATING };
  if (error instanceof ModeUnavailable || refused(error, 'fulfillmentModeUnavailable')) return { problem: CheckoutProblem.INVALID, fieldErrors: { mode: MODE_UNAVAILABLE } };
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
    async ({ details, providerId }) => {
      if (running.current) return { ok: false, problem: 'busy' };
      running.current = true;
      setPending(true);
      setOutcome(null);
      try {
        const result = await placeOrder(apiClient, { stallId, entry, details, providerId });
        await queryClient.invalidateQueries({ queryKey: cartKeys.detail(entry.cartId) });
        if (!result.ok) setOutcome(result);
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
