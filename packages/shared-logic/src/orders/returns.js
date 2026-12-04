// Order returns (ADR-029; user decision 26d; built backend routes of store run 33, E08-T04 / E08-T06): the buyer asks to return
// delivered goods within 7 calendar days of delivery (Asia/Ho_Chi_Minh), the refund goes to the original payment method and
// the stock goes back only after staff inspect the goods.
// Built routes (IAM session only; another buyer's or an unknown order or return is a plain `404`):
//   `POST /me/orders/{orderId}/returns` `{ lines: [{ lineItemId, quantity, reasonId?, note? }] }` (1-100 lines, whole units, note at
//   most 500 characters) → the return view; `GET /me/orders/{orderId}/returns` → the order's returns, oldest first, no paging;
//   `POST /me/returns/{returnId}/cancel` → the return view (only while nothing was inspected; a repeat is a no-op).
// Return view: `{ id, orderId, displayId, status (requested | partially_received | received | canceled), refundAmount, requestedAt,
//   receivedAt, items: [{ id, lineItemId, quantity, receivedQuantity, damagedQuantity, reasonId }] }`.
// Refusals (backend note `2026-12-04-order-returns-routes.md`, store-api cd0bc301): every refusal carries a stable `reason`. Request:
//   `409` `returnNotDelivered`, `returnWindowClosed`, `returnQuantityExceeded`; `400` `returnNoLines`, `returnLineInvalid`, `returnQuantityInvalid`.
//   Cancel: `409` `returnAlreadyInspected`, `returnCanceled`, `returnNotActionable`. `returnNotRefundableAutomatically`, `returnRefundBalanceTooLow` and
//   `returnQuantityOutOfBounds` belong to the staff inspection, so a buyer never sees them (the generic word covers one). A `409` with a
//   reason this client does not know gets the generic per-action word; the English message is never matched.
// Reason and note (ADR-034 D1): each line may carry one of five reason ids of store migration V100 (`RETURN_REASONS`, PROVISIONAL: the
// store has no reason list route and does not check the id) and a free note. Both are optional (ASSUMPTION (needs user confirmation)).
// Personal data: return views live in the query cache under the order's key (dropped by the order cache reset), never in storage
// or logs; the free `note` of a line is never read back, and no price or amount is ever sent (ADR-001 D5).
import { useEffect, useRef } from 'react';
import { ErrorKind } from '@mnd-market/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApiClient } from '../api/storefront-api.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { orderKeys } from './orders.js';
import { remainingMs, useNow } from '../utils/countdown.js';

/** User decision 26d: calendar days after the delivery day. */
export const RETURN_WINDOW_DAYS = 7;
/** Backend `ReturnRequestBody.Line.note`: at most 500 characters. */
export const RETURN_NOTE_MAX = 500;
/** PROVISIONAL (ADR-034 D1): the ids seeded by store V100, with the buyer's wording, in the order the picker shows them. */
export const RETURN_REASONS = Object.freeze([
  { id: 'retrsn_damaged', label: 'Hàng bị hư hỏng' },
  { id: 'retrsn_not_delivered', label: 'Chưa nhận được hàng' },
  { id: 'retrsn_wrong_item', label: 'Giao sai hàng' },
  { id: 'retrsn_not_as_described', label: 'Không đúng mô tả' },
  { id: 'retrsn_other', label: 'Lý do khác' },
]);
/** The wording of a known reason id, or null (an unknown or missing id is not shown). */
export const returnReasonLabel = (id) => RETURN_REASONS.find((reason) => reason.id === id)?.label ?? null;
export const ReturnStatus = Object.freeze({
  REQUESTED: 'requested',
  PARTIALLY_RECEIVED: 'partially_received',
  RECEIVED: 'received',
  CANCELED: 'canceled',
});
const RETURN_STATUS_LABELS = Object.freeze({
  requested: 'Đã gửi yêu cầu',
  partially_received: 'Đã nhận một phần',
  received: 'Đã nhận hàng trả',
  canceled: 'Đã hủy',
});
/** The Vietnamese wording of a return status; a neutral word for a status this client does not know. */
export const returnStatusLabel = (status) => (Object.hasOwn(RETURN_STATUS_LABELS, status ?? '') ? RETURN_STATUS_LABELS[status] : 'Đang xử lý');

export const returnsKey = (orderId) => [...orderKeys.detail(orderId), 'returns'];

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const WHOLE = /^\d+(\.0+)?$/;
/** A whole, non-negative number as sent (`3`, `"3"`, `"3.0"`), or null. */
function whole(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? value : null;
  if (typeof value === 'string' && WHOLE.test(value.trim())) return Number(value);
  return null;
}
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const instant = (value) => (typeof value === 'string' && ISO.test(value) && Number.isFinite(Date.parse(value)) ? value : null);

function toReturnLine(raw) {
  const lineItemId = text(raw?.lineItemId);
  const quantity = whole(raw?.quantity);
  if (!lineItemId || quantity === null || quantity < 1) return null;
  return { id: text(raw.id) || null, lineItemId, quantity, receivedQuantity: whole(raw.receivedQuantity) ?? 0, damagedQuantity: whole(raw.damagedQuantity) ?? 0, reasonId: text(raw.reasonId) || null };
}

/** `OrderReturnView` → `{ id, orderId, displayId, status, refundAmount, requestedAt, receivedAt, items }`, or null without an ID. */
export function toReturn(raw) {
  const id = text(raw?.id);
  if (!id) return null;
  return {
    id,
    orderId: text(raw.orderId) || null,
    displayId: raw.displayId === null || raw.displayId === undefined ? null : text(String(raw.displayId)) || null,
    status: text(raw.status) || null,
    refundAmount: whole(raw.refundAmount) ?? 0,
    requestedAt: instant(raw.requestedAt),
    receivedAt: instant(raw.receivedAt),
    items: (Array.isArray(raw.items) ? raw.items : []).map(toReturnLine).filter(Boolean),
  };
}

const ordersPath = (orderId) => `/me/orders/${encodeURIComponent(orderId)}/returns`;

export async function fetchOrderReturns(apiClient, orderId, { signal } = {}) {
  const { data } = await apiClient.get(ordersPath(orderId), { signal });
  return (Array.isArray(data) ? data : []).map(toReturn).filter(Boolean);
}

/**
 * Asks for a return. `lines` is `[{ lineItemId, quantity, reasonId?, note? }]`; lines with no units are dropped, and a request with no
 * unit, a fractional quantity, an unknown reason or an over-long note never leaves the client (TypeError). A blank reason or note is
 * omitted (ADR-034 D1).
 */
export async function requestReturn(apiClient, orderId, { lines }) {
  const body = (Array.isArray(lines) ? lines : []).filter((l) => l?.quantity !== 0).map((l) => {
    if (!text(l?.lineItemId) || !Number.isSafeInteger(l.quantity) || l.quantity < 1) throw new TypeError('Each line needs a whole number of units');
    const reasonId = text(l.reasonId);
    if (reasonId && returnReasonLabel(reasonId) === null) throw new TypeError('Unknown return reason');
    const note = text(l.note);
    if (note.length > RETURN_NOTE_MAX) throw new TypeError(`A note is at most ${RETURN_NOTE_MAX} characters`);
    return { lineItemId: l.lineItemId, quantity: l.quantity, ...(reasonId ? { reasonId } : {}), ...(note ? { note } : {}) };
  });
  if (body.length === 0) throw new TypeError('At least one unit is required');
  const { data } = await apiClient.post(ordersPath(orderId), { lines: body });
  return toReturn(data);
}

export async function cancelReturn(apiClient, returnId) {
  const { data } = await apiClient.post(`/me/returns/${encodeURIComponent(returnId)}/cancel`);
  return toReturn(data);
}

/**
 * The order's lines that can still be returned: `[{ lineItemId, title, variantTitle, ordered, remaining }]`, only lines with an ID and
 * units left (ordered minus the units of this order's returns that are not canceled).
 */
export function returnableLines(order, returns) {
  const taken = new Map();
  for (const r of returns ?? []) {
    if (r.status === ReturnStatus.CANCELED) continue;
    for (const item of r.items) taken.set(item.lineItemId, (taken.get(item.lineItemId) ?? 0) + item.quantity);
  }
  return (order?.lines ?? [])
    .filter((line) => line.id)
    .map((line) => ({ lineItemId: line.id, title: line.title, variantTitle: line.variantTitle ?? null, ordered: line.quantity, remaining: Math.max(0, line.quantity - (taken.get(line.id) ?? 0)) }))
    .filter((line) => line.remaining > 0);
}

/**
 * The return window of an order (ADR-035 D3, store R43): `{ state, remainingMs }`. `none` when the store sent no `returnWindowEndsAt` (nothing
 * delivered yet), `open` before that instant, `closed` at or after it (the end is exclusive). The client only compares with the instant
 * the store sent; it computes no window of its own.
 */
export function returnWindow(order, now = Date.now()) {
  const left = remainingMs(order?.returnWindowEndsAt, now);
  if (left === null) return { state: 'none', remainingMs: null };
  return left > 0 ? { state: 'open', remainingMs: left } : { state: 'closed', remainingMs: 0 };
}

/** ADR-029 D1: only a completed order shows the request action, and not after its window closed; the backend decides "delivered". */
export const canRequestReturn = (order, now = Date.now()) => order?.buyerStatus === 'completed' && returnWindow(order, now).state !== 'closed';

/**
 * The live return window of the order page (ADR-035 D3): `{ state, remainingMs, canRequest }`, ticking each 30 s and at the end instant.
 * `onClosed` is called once when the window passes while the page is open (the app reads the order again); a window already closed
 * when the order loads does not call it.
 */
export function useReturnWindow(order, onClosed) {
  const now = useNow(order?.returnWindowEndsAt ?? null, 30_000);
  const info = returnWindow(order, now);
  const previous = useRef(info.state);
  useEffect(() => {
    if (previous.current === 'open' && info.state === 'closed') onClosed?.();
    previous.current = info.state;
  }, [info.state, onClosed]);
  return { ...info, canRequest: canRequestReturn(order, now) };
}

const REASON_PROBLEMS = [
  ['notDelivered', 'returnNotDelivered'],
  ['windowClosed', 'returnWindowClosed'],
  ['quantityExceeded', 'returnQuantityExceeded'],
  ['alreadyInspected', 'returnAlreadyInspected'],
  ['canceled', 'returnCanceled'],
  ['notActionable', 'returnNotActionable'],
  ['invalid', 'returnNoLines'],
  ['invalid', 'returnLineInvalid'],
  ['invalid', 'returnQuantityInvalid'],
];

/**
 * What went wrong, for the screen's words (ADR-029 D6): the refusal `reason` first, then the status. `action` is 'request' or
 * 'cancel'. One of 'notDelivered', 'windowClosed', 'quantityExceeded', 'alreadyInspected', 'canceled', 'notActionable', 'notCancelable'
 * (a cancel `409` with an unknown reason), 'refused' (a request `409` with an unknown reason), 'invalid', 'notFound', 'signIn' or 'failed'.
 */
export function returnProblem(error, action = 'request') {
  if (!error) return null;
  if (error instanceof TypeError) return 'invalid';
  const reasoned = (name) => typeof error.hasReason === 'function' && error.hasReason(name);
  for (const [problem, name] of REASON_PROBLEMS) if (reasoned(name)) return problem;
  switch (error.kind) {
    case ErrorKind.NOT_FOUND:
      return 'notFound';
    case ErrorKind.CONFLICT:
      return action === 'cancel' ? 'notCancelable' : 'refused';
    case ErrorKind.VALIDATION:
      return 'invalid';
    case ErrorKind.UNAUTHORIZED:
    case ErrorKind.FORBIDDEN:
      return 'signIn';
    default:
      return 'failed';
  }
}

/**
 * The returns of one order and the two actions. Reads nothing until `enabled`. After a request or a cancel the list is read again.
 */
export function useOrderReturns(orderId, { enabled = true } = {}) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const signedIn = useSessionStore((s) => s.status) === SessionStatus.SIGNED_IN;
  const active = enabled && signedIn && Boolean(orderId);
  const query = useQuery({ queryKey: returnsKey(orderId), queryFn: ({ signal }) => fetchOrderReturns(apiClient, orderId, { signal }), enabled: active });
  const refresh = () => queryClient.invalidateQueries({ queryKey: returnsKey(orderId) });
  const request = useMutation({ mutationFn: (input) => requestReturn(apiClient, orderId, input), onSuccess: refresh });
  const cancel = useMutation({ mutationFn: (returnId) => cancelReturn(apiClient, returnId), onSuccess: refresh, onError: refresh });
  return {
    enabled: active,
    isLoading: active && query.isPending,
    error: query.error,
    onRetry: () => query.refetch(),
    returns: query.data ?? [],
    request: (input) => request.mutateAsync(input),
    requesting: request.isPending,
    requestProblem: returnProblem(request.error, 'request'),
    resetRequest: request.reset,
    cancel: (returnId) => cancel.mutateAsync(returnId),
    canceling: cancel.isPending,
    cancelProblem: returnProblem(cancel.error, 'cancel'),
    resetCancel: cancel.reset,
  };
}

/**
 * The returns of one order for a row of the order list (ADR-035 D1). Read-only, same query key as the order page, so the page reuses the
 * cache. Only a completed order can have a return, so the caller passes `enabled` for those. A failed read shows nothing (the row stays usable).
 */
export function useOrderReturnList(orderId, { enabled = true } = {}) {
  const apiClient = useApiClient();
  const signedIn = useSessionStore((s) => s.status) === SessionStatus.SIGNED_IN;
  const active = enabled && signedIn && Boolean(orderId);
  const query = useQuery({ queryKey: returnsKey(orderId), queryFn: ({ signal }) => fetchOrderReturns(apiClient, orderId, { signal }), enabled: active, retry: false });
  return query.data ?? [];
}
