// Web checkout (ADR-006; Storefront SAD §4 J5, §7). Order of calls: save the buyer's details on the cart →
// prepare checkout with the payment method → complete into an order.
// - Built (Cart SAD §9, §13; backend E07-T20): `POST /carts/{id}/checkout` `{providerId}` → snapshot with
//   `paymentSession.id`; `POST …/checkout/reset`; `POST …/checkout/complete` `{sessionId}` → `{orderId, replayed}`.
// - PROVISIONAL (R12, MARKET-REQ-2026-11-24-stall-checkout-details): `PUT /carts/{id}/fulfillment`
//   `{mode, address {block, unit}, note}`, and the cart's `paymentMethods`.
// - PROVISIONAL (backend E07-T19): `403 signInRequired`, `409 stallNotOperating` at checkout.
// The address and note are the buyer's personal data: never logged or stored, only sent (SAD §12).
import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { CART_TOKEN_HEADER, cartKeys } from '../carts/carts.js';
import { useCartStore } from '../stores/cart-store.js';

export const PaymentMethod = Object.freeze({ COD: 'cod', VIETQR: 'vietqr_direct' });
/** Until the backend lists a cart's methods (R12), a stall offers these (backend E07-T19), in this order (ADR-006 D3). */
export const DEFAULT_PAYMENT_METHODS = Object.freeze([PaymentMethod.COD, PaymentMethod.VIETQR]);
export const NOTE_MAX_LENGTH = 500;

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

/** The methods to offer for a cart read by toCart(): the backend's list when it gives one, else the default. */
export const offeredPaymentMethods = (cart) => (cart?.paymentMethods?.length ? cart.paymentMethods : DEFAULT_PAYMENT_METHODS);

/**
 * The form's values → the R12 body, plus client-side checks (Vietnamese copy keyed like backend fields).
 * @returns {{ body: object, fieldErrors: Record<string, string> }}
 */
export function toCheckoutDetails({ mode, block, unit, note, paymentMethod }, { modes = [], paymentMethods = DEFAULT_PAYMENT_METHODS } = {}) {
  const fieldErrors = {};
  if (!modes.includes(mode)) fieldErrors.mode = 'Chọn cách nhận món.';
  const address = mode === 'SELF_DELIVERY' ? { block: text(block), unit: text(unit) } : null;
  if (address && !address.block) fieldErrors['address.block'] = 'Nhập block hoặc toà nhà.';
  if (address && !address.unit) fieldErrors['address.unit'] = 'Nhập số căn hộ.';
  const cleanNote = text(note);
  if (cleanNote.length > NOTE_MAX_LENGTH) fieldErrors.note = `Ghi chú tối đa ${NOTE_MAX_LENGTH} ký tự.`;
  if (!paymentMethods.includes(paymentMethod)) fieldErrors.providerId = 'Chọn cách thanh toán.';
  return { body: { mode, ...(address ? { address } : {}), ...(cleanNote ? { note: cleanNote } : {}) }, fieldErrors };
}

const headersFor = (entry) => (entry.guestToken ? { [CART_TOKEN_HEADER]: entry.guestToken } : undefined);
const cartPath = (entry) => `/carts/${encodeURIComponent(entry.cartId)}`;

/** A `409` that a reset can clear: the attempt was prepared with another total or method (Cart SAD §9). */
const changedAttempt = (error) => error?.kind === ErrorKind.CONFLICT && !error.hasCode?.('stallNotOperating') && !error.hasCode?.('fulfillmentRequired') && !error.hasCode?.('incompleteTotals');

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
      if (!changedAttempt(error)) throw error;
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
    throw lastError;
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

/** A failure → `{ problem, fieldErrors, error }` for the form (ADR-006 D8). */
export function toCheckoutProblem(error) {
  if (error?.hasCode?.('signInRequired')) return { problem: CheckoutProblem.SIGN_IN_REQUIRED };
  if (error?.hasCode?.('stallNotOperating')) return { problem: CheckoutProblem.STALL_NOT_OPERATING };
  if (error?.hasCode?.('fulfillmentRequired')) return { problem: CheckoutProblem.DETAILS_REQUIRED };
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
