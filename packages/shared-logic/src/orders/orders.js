// The order and its payment instructions for the payment screen (ADR-007 D1; Storefront SAD §4 J6, §7).
// - Built (backend E08-T06-B; backend ADR-048 D5): `GET /me/orders/{orderId}` → `BuyerOrderDetail`, for the
//   buyer's IAM session only. Only the fields below are read; the delivery address and the lines are not
//   (E02-T10).
// - PROVISIONAL (backend ADR-060, our R13; E08-T15 and E07-T18 approved, not built):
//   `GET /orders/{orderId}/payment-instructions` → `{ orderId, displayId, providerId, qrPayload, amount,
//   reference, payee, state }` for a `vietqr_direct` order. Outside `pending_collection`, `qrPayload`, `payee`
//   and `reference` are null (D7); `reference` is the display ID in digits (D4).
// The payee's bank account is a household seller's data: kept in the query cache only, never logged, never in
// a URL or a query key (ADR-007 D7).
import { useQuery } from '@tanstack/react-query';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';

export const orderKeys = createQueryKeys('order');
/** The instructions are cached under their order, by order ID only. */
export const paymentInstructionsKey = (orderId) => [...orderKeys.detail(orderId), 'payment-instructions'];

/** The backend's `BuyerPaymentState` values the payment screen tells apart (backend E08-T06-B). */
export const PaymentState = Object.freeze({
  PENDING_COLLECTION: 'pending_collection',
  CAPTURED: 'captured',
  CANCELED: 'canceled',
});
const PAYMENT_STATES = ['not_paid', 'awaiting', 'authorized', 'partially_authorized', 'pending_collection', 'partially_captured', 'captured', 'canceled', 'failed'];

const WHOLE_NUMBER = /^\d+(\.0+)?$/;
const text = (value) => (typeof value === 'string' ? value.trim() : '');
/** A whole VND amount as a number, or null (the backend's BigDecimal may arrive as `90000` or `"90000.00"`). */
function vnd(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? value : null;
  if (typeof value === 'string' && WHOLE_NUMBER.test(value)) return Number(value);
  return null;
}

/**
 * `BuyerOrderDetail` → `{ id, displayId, total, providerId, paymentState, buyerStatus, fulfillmentMode }`, or
 * null without an ID. `total` is whole VND or null; an unknown payment state is null.
 */
export function toOrder(raw) {
  if (raw === null || typeof raw !== 'object' || !text(raw.id)) return null;
  const isVnd = (raw.totals?.currencyCode ?? raw.currencyCode) === 'VND';
  const state = text(raw.payment?.state);
  const mode = raw.fulfillment?.mode;
  return {
    id: raw.id,
    displayId: text(raw.displayId) || null,
    total: isVnd ? vnd(raw.totals?.total) : null,
    providerId: text(raw.payment?.providerId) || null,
    paymentState: PAYMENT_STATES.includes(state) ? state : null,
    buyerStatus: text(raw.buyerStatus) || null,
    fulfillmentMode: mode === 'DELIVERY' || mode === 'PICKUP' ? mode : null,
  };
}

const orderPath = (orderId) => `/me/orders/${encodeURIComponent(orderId)}`;

export async function fetchOrder(apiClient, orderId, { signal } = {}) {
  const { data } = await apiClient.get(orderPath(orderId), { signal });
  return toOrder(data);
}

/**
 * PROVISIONAL (backend ADR-060): the instructions. While the collection awaits payment they need a payload, a
 * reference and a whole-VND amount, or the result is null (not showable as received, ADR-007 D6). In any
 * other known state the backend withholds the payload, payee and reference (ADR-060 D7): the result then
 * carries the state only, with `qrPayload` null. The payload is kept exactly as sent: never trimmed, parsed,
 * or rebuilt (D2).
 * @returns {{ qrPayload: string, amount: number, reference: string, displayId: string|null,
 *   payee: { bankName: string|null, bankBin: string|null, accountNumber: string|null, accountName: string|null },
 *   state: string|null } | null}
 */
export function toPaymentInstructions(raw) {
  if (raw === null || typeof raw !== 'object') return null;
  const reported = text(raw.state);
  if (PAYMENT_STATES.includes(reported) && reported !== PaymentState.PENDING_COLLECTION) {
    return { qrPayload: null, amount: null, reference: null, displayId: text(raw.displayId) || null, payee: null, state: reported };
  }
  const qrPayload = typeof raw.qrPayload === 'string' && raw.qrPayload !== '' && raw.qrPayload === raw.qrPayload.trim() ? raw.qrPayload : null;
  const amount = raw.amount?.currencyCode === 'VND' ? vnd(raw.amount.amount) : null;
  const reference = typeof raw.reference === 'string' && raw.reference.trim() !== '' ? raw.reference : null;
  if (!qrPayload || amount === null || !reference) return null;
  const payee = raw.payee && typeof raw.payee === 'object' ? raw.payee : {};
  const state = text(raw.state);
  return {
    qrPayload,
    amount,
    reference,
    displayId: text(raw.displayId) || null,
    payee: {
      bankName: text(payee.bankName) || null,
      bankBin: text(payee.bankBin) || null,
      accountNumber: text(payee.accountNumber) || null,
      accountName: text(payee.accountName) || null,
    },
    state: PAYMENT_STATES.includes(state) ? state : null,
  };
}

export async function fetchPaymentInstructions(apiClient, orderId, { signal } = {}) {
  const { data } = await apiClient.get(`/orders/${encodeURIComponent(orderId)}/payment-instructions`, { signal });
  return toPaymentInstructions(data);
}

/** The buyer's order (built route). Waits for a session: both order routes refuse an anonymous caller. */
export function useOrder(orderId) {
  const apiClient = useApiClient();
  const status = useSessionStore((s) => s.status);
  return useQuery({
    queryKey: orderKeys.detail(orderId),
    queryFn: ({ signal }) => fetchOrder(apiClient, orderId, { signal }),
    enabled: Boolean(orderId) && status === SessionStatus.SIGNED_IN,
  });
}

/** PROVISIONAL (R13): the VietQR instructions of an order, only when `enabled` (a `vietqr_direct` order awaiting payment). */
export function usePaymentInstructions(orderId, { enabled = true } = {}) {
  const apiClient = useApiClient();
  const status = useSessionStore((s) => s.status);
  return useQuery({
    queryKey: paymentInstructionsKey(orderId),
    queryFn: ({ signal }) => fetchPaymentInstructions(apiClient, orderId, { signal }),
    enabled: enabled && Boolean(orderId) && status === SessionStatus.SIGNED_IN,
  });
}

/** Which payment screen an order gets (ADR-007 D3, D5, D6). */
export const PaymentView = Object.freeze({
  VIETQR: 'vietqr',
  CASH: 'cash',
  CAPTURED: 'captured',
  CANCELED: 'canceled',
  PROCESSING: 'processing',
  UNAVAILABLE: 'unavailable',
});

/** A `vietqr_direct` order awaiting payment: the only case that loads the instructions (D1). */
export const needsPaymentInstructions = (order) =>
  order?.providerId === 'vietqr_direct' && order.paymentState === PaymentState.PENDING_COLLECTION && order.buyerStatus !== 'canceled';

/**
 * The screen for an order read by toOrder(), and, for a VietQR order awaiting payment, its instructions:
 * `undefined` while not needed, `null` when missing or not showable. The instructions' state is the newer one.
 */
export function paymentViewFor(order, instructions) {
  if (order.buyerStatus === 'canceled' || order.paymentState === PaymentState.CANCELED) return PaymentView.CANCELED;
  if (order.paymentState === PaymentState.CAPTURED) return PaymentView.CAPTURED;
  if (order.providerId === 'cod') return PaymentView.CASH;
  if (!needsPaymentInstructions(order)) return PaymentView.PROCESSING;
  if (!instructions) return PaymentView.UNAVAILABLE;
  if (instructions.state === PaymentState.CAPTURED) return PaymentView.CAPTURED;
  if (instructions.state === PaymentState.CANCELED) return PaymentView.CANCELED;
  return instructions.state === PaymentState.PENDING_COLLECTION && instructions.qrPayload ? PaymentView.VIETQR : PaymentView.PROCESSING;
}
