// The buyer's orders (Storefront SAD §4 J6, J7, §7) and the payment instructions of one order (ADR-007 D1).
// - Built (backend E08-T06-B; backend ADR-048 D5, D6; OMS SAD §14), for the buyer's IAM session only (an API
//   key alone is `403`; another buyer's order, a draft or a deleted order is `404`):
//   - `GET /me/orders?page=&limit=` → `BuyerOrderListItem[]`, newest first, `page` from 0, `limit` at most 50,
//     paging in `meta {total, page, limit}`. The `status` filter is not used: it scans only the newest 500
//     orders (`meta.truncated`).
//   - `GET /me/orders/{orderId}` → `BuyerOrderDetail`.
//   The JSON keys are documented by backend ADR-066 (the answer to R19; OMS SAD §14 "Response keys"), including
//   `items[].productTitle` (D4, built by E08-T18). The address keys `address1` (block) and `address2` (unit)
//   follow backend ADR-058 D3.
// - Built (backend ADR-060, our R13; E07-T18 and E08-T15, compared with the built `OrderPaymentInstructions` in E02-T08):
//   `GET /orders/{orderId}/payment-instructions` → `{ orderId, displayId, providerId, qrPayload, amount,
//   reference, payee, state }` for a `vietqr_direct` order. Outside `pending_collection`, `qrPayload`, `payee`
//   and `reference` are null (D7); `reference` is the display ID in digits (D4).
// Personal data: the buyer's own delivery address is kept in the query cache only, never logged, stored, or
// put in a query key (SAD §12); the order cache is dropped whenever the session changes (useOrderCacheReset).
// The payee's bank account is a household seller's data: kept in the query cache only, never logged, never in
// a URL or a query key (ADR-007 D7). A merchant phone, staff identity, `metadata`, the buyer's name and phone
// on the address, and any other field are never read, whatever the response holds.
import { useInfiniteQuery, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { stallByStoreKey, fetchStallByStore } from '../stalls/stalls.js';
import { variantOption } from '../utils/format.js';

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

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
/** An ISO 8601 instant with an offset, as sent, or null. */
const instant = (value) => (typeof value === 'string' && ISO_INSTANT.test(value) && Number.isFinite(Date.parse(value)) ? value : null);
/** A whole, positive quantity (the backend's BigDecimal), or null. */
const quantity = (value) => {
  const n = vnd(value);
  return n !== null && n > 0 ? n : null;
};
const fulfillmentModeOf = (raw) => {
  const mode = raw?.fulfillment?.mode;
  return mode === 'DELIVERY' || mode === 'PICKUP' ? mode : null;
};

/**
 * One line → `{ id, productId, title, variantTitle, quantity, unitPrice, subtotal }`; amounts are whole VND or null. Null without a
 * name or quantity. Backend ADR-066 D3, D4 (built by E08-T18): `title` is the variant title when there is one, so the
 * dish name is `productTitle`, falling back to `title`; `variantTitle` is the option (as the cart line, ADR-056 D2),
 * null when it only repeats the dish name (user decision 2026-12-01).
 */
function toOrderLine(raw, isVnd) {
  const title = text(raw?.productTitle) || text(raw?.title);
  const count = quantity(raw?.quantity);
  if (!title || count === null) return null;
  return {
    // Built (backend E08-T20, ADR-075 D4): `id` is the `orderItemId` that `POST /reviews` names. The review state is
    // not on the line: it comes from `GET /me/reviews?orderId=` (feedback/reviews.js; ADR-018 D2).
    id: text(raw.id) || null,
    productId: text(raw.productId) || null,
    title,
    variantTitle: variantOption(title, raw.variantTitle) || null,
    quantity: count,
    unitPrice: isVnd ? vnd(raw.unitPrice) : null,
    subtotal: isVnd ? vnd(raw.subtotal) : null,
  };
}

/** The buyer's own delivery address → `{ block, unit }` (backend ADR-058 D3), or null. Nothing else on it is read. */
function toDeliveryAddress(raw) {
  if (raw === null || typeof raw !== 'object') return null;
  const block = text(raw.address1);
  const unit = text(raw.address2);
  return block || unit ? { block: block || null, unit: unit || null } : null;
}

/**
 * `BuyerOrderDetail` → `{ id, displayId, storeId, total, creditTotal, shippingTotal, providerId, paymentState, buyerStatus, fulfillmentMode,
 * lines, deliveryAddress, createdAt, canceledAt, deliveredAt, returnWindowEndsAt }`, or null without an ID. `total` is whole VND or null; an
 * unknown payment state is null; `buyerStatus` is kept as sent (buyerStatusLabel() words an unknown value).
 */
export function toOrder(raw) {
  if (raw === null || typeof raw !== 'object' || !text(raw.id)) return null;
  const isVnd = (raw.totals?.currencyCode ?? raw.currencyCode) === 'VND';
  const state = text(raw.payment?.state);
  const fulfillmentMode = fulfillmentModeOf(raw);
  return {
    id: raw.id,
    displayId: text(raw.displayId) || null,
    storeId: text(raw.storeId) || null,
    total: isVnd ? vnd(raw.totals?.total) : null,
    providerId: text(raw.payment?.providerId) || null,
    paymentState: PAYMENT_STATES.includes(state) ? state : null,
    creditTotal: isVnd ? vnd(raw.totals?.creditTotal) ?? 0 : 0,
    // The stall's self-delivery fee (backend ADR-093); 0 for pickup or a free stall.
    shippingTotal: isVnd ? (vnd(raw.totals?.shippingTotal) ?? vnd(raw.totals?.shippingSubtotal) ?? 0) : 0,
    buyerStatus: text(raw.buyerStatus) || null,
    fulfillmentMode,
    lines: (Array.isArray(raw.items) ? raw.items : []).map((line) => toOrderLine(line, isVnd)).filter(Boolean),
    deliveryAddress: fulfillmentMode === 'PICKUP' ? null : toDeliveryAddress(raw.deliveryAddress),
    createdAt: instant(raw.createdAt),
    canceledAt: instant(raw.canceledAt),
    // Built (store R43, ADR-096): the delivery and the end-exclusive end of the return window; both null until something is delivered.
    deliveredAt: instant(raw.deliveredAt),
    returnWindowEndsAt: instant(raw.returnWindowEndsAt),
  };
}

/**
 * `BuyerOrderListItem` → `{ id, displayId, storeId, total, buyerStatus, itemCount, createdAt }`, or null
 * without an ID. Only these fields reach the query cache.
 */
export function toOrderSummary(raw) {
  if (raw === null || typeof raw !== 'object' || !text(raw.id)) return null;
  return {
    id: raw.id,
    displayId: text(raw.displayId) || null,
    storeId: text(raw.storeId) || null,
    total: raw.currencyCode === 'VND' ? vnd(raw.total) : null,
    buyerStatus: text(raw.buyerStatus) || null,
    itemCount: Number.isSafeInteger(raw.itemCount) && raw.itemCount >= 0 ? raw.itemCount : null,
    createdAt: instant(raw.createdAt),
  };
}

const orderPath = (orderId) => `/me/orders/${encodeURIComponent(orderId)}`;

export async function fetchOrder(apiClient, orderId, { signal } = {}) {
  const { data } = await apiClient.get(orderPath(orderId), { signal });
  return toOrder(data);
}

/** Orders per page of the list (the backend default; at most 50). */
export const ORDER_PAGE_SIZE = 20;

/**
 * One page of the buyer's orders, newest first. More pages exist while `(page + 1) * limit < total`; without
 * usable `meta`, a full page means there may be more.
 * @returns {Promise<{ orders: object[], page: number, hasMore: boolean }>}
 */
export async function fetchOrdersPage(apiClient, { page = 0, limit = ORDER_PAGE_SIZE, signal } = {}) {
  const { data, meta } = await apiClient.get('/me/orders', { query: { page, limit }, signal });
  const raw = Array.isArray(data) ? data : [];
  const hasMore = meta && Number.isFinite(meta.total) && Number.isFinite(meta.limit) ? (page + 1) * meta.limit < meta.total : raw.length >= limit;
  return { orders: raw.map(toOrderSummary).filter(Boolean), page, hasMore };
}

/** The buyer's orders, paged; waits for a session. The key holds no personal data. */
export function useOrders() {
  const apiClient = useApiClient();
  const status = useSessionStore((s) => s.status);
  return useInfiniteQuery({
    queryKey: orderKeys.list({}),
    queryFn: ({ pageParam, signal }) => fetchOrdersPage(apiClient, { page: pageParam, signal }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: status === SessionStatus.SIGNED_IN,
  });
}

const stallQuery = (apiClient, storeId) => ({
  queryKey: stallByStoreKey(storeId),
  queryFn: ({ signal }) => fetchStallByStore(apiClient, storeId, { signal }),
  enabled: Boolean(storeId),
  // A stall's name rarely changes; one read per screen visit is enough.
  staleTime: 5 * 60 * 1000,
});

/**
 * The order list screen (J7): the orders, each with its stall's name once known (`null` while loading, or
 * when the store is not a stall or the lookup failed: the row then leaves the stall out). An order repeated
 * on a later page (a new order shifted the pages) is shown once.
 * @returns props for `OrderList` from `@mnd-market/ui`, minus the link renderer
 */
export function useOrderList() {
  const apiClient = useApiClient();
  const query = useOrders();
  const seen = new Set();
  const orders = (query.data?.pages ?? []).flatMap((page) => page.orders).filter((order) => !seen.has(order.id) && seen.add(order.id));
  const storeIds = [...new Set(orders.map((order) => order.storeId).filter(Boolean))];
  const stalls = useQueries({ queries: storeIds.map((storeId) => stallQuery(apiClient, storeId)) });
  const names = new Map(storeIds.map((storeId, i) => [storeId, stalls[i]?.data?.name ?? null]));
  return {
    orders: query.data ? orders.map((order) => ({ ...order, stallName: names.get(order.storeId) ?? null })) : undefined,
    isLoading: query.isPending,
    error: query.error,
    onRetry: () => query.refetch(),
    hasMore: Boolean(query.hasNextPage),
    isLoadingMore: query.isFetchingNextPage,
    onLoadMore: () => query.fetchNextPage(),
  };
}

/**
 * The order detail screen (J7): the order, then its stall by store. The stall's own `404` or failure leaves
 * `stall` null and never hides the order (ADR-048 D9).
 * The stall's Zalo contact (ADR-003 D6) comes with it, null when the stall has none.
 * @returns {{ order: import('@tanstack/react-query').UseQueryResult, stall: { name: string, locationLabel: string,
 *   contact: { channel: 'zalo', zaloUserId: string } | null } | null,
 *   notFound: boolean }}
 */
export function useOrderDetail(orderId) {
  const apiClient = useApiClient();
  const order = useOrder(orderId);
  const stall = useQuery(stallQuery(apiClient, order.data?.storeId ?? null));
  return {
    order,
    stall: stall.data ? { name: stall.data.name, locationLabel: stall.data.locationLabel, contact: stall.data.contact } : null,
    // A response the client cannot read is shown as not found, like a 404.
    notFound: order.error?.kind === ErrorKind.NOT_FOUND || (order.isSuccess && order.data === null),
  };
}

/**
 * Drops every order query (the list, the details with the buyer's address, and the payment instructions) when
 * the session's token changes or ends, so a buyer who signs in on the same tab never sees an earlier buyer's
 * orders. Mount once, inside the query client provider.
 */
export function useOrderCacheReset() {
  const queryClient = useQueryClient();
  const accessToken = useSessionStore((s) => s.accessToken);
  useEffect(() => () => queryClient.removeQueries({ queryKey: orderKeys.all }), [accessToken, queryClient]);
}

/**
 * The instructions (backend ADR-060, built by E08-T15). While the collection awaits payment they need a payload, a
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

/** The VietQR instructions of an order, only when `enabled` (a `vietqr_direct` order awaiting payment). */
export function usePaymentInstructions(orderId, { enabled = true } = {}) {
  const apiClient = useApiClient();
  const status = useSessionStore((s) => s.status);
  return useQuery({
    queryKey: paymentInstructionsKey(orderId),
    queryFn: ({ signal }) => fetchPaymentInstructions(apiClient, orderId, { signal }),
    enabled: enabled && Boolean(orderId) && status === SessionStatus.SIGNED_IN,
  });
}

/** The backend's closed `buyerStatus` list (backend ADR-048 D6; OMS SAD §14). */
export const BuyerStatus = Object.freeze({
  AWAITING_PAYMENT_CONFIRMATION: 'awaiting_payment_confirmation',
  PREPARING: 'preparing',
  READY_FOR_PICKUP: 'ready_for_pickup',
  OUT_FOR_DELIVERY: 'out_for_delivery',
  COMPLETED: 'completed',
  CANCELED: 'canceled',
  ON_HOLD: 'on_hold',
});

// The buyer-facing wording (ADR-003 D5; user decision 2026-11-27, E02-T10).
const BUYER_STATUS_LABELS = Object.freeze({
  [BuyerStatus.AWAITING_PAYMENT_CONFIRMATION]: 'Chờ gian hàng xác nhận thanh toán',
  [BuyerStatus.PREPARING]: 'Đang chuẩn bị',
  [BuyerStatus.READY_FOR_PICKUP]: 'Sẵn sàng để nhận',
  [BuyerStatus.OUT_FOR_DELIVERY]: 'Đang giao',
  [BuyerStatus.COMPLETED]: 'Đã hoàn thành',
  [BuyerStatus.CANCELED]: 'Đã huỷ',
  [BuyerStatus.ON_HOLD]: 'Đang chờ xử lý',
});
/** Shown for a value outside the closed list, or none (ADR-003 D5). */
export const UNKNOWN_BUYER_STATUS_LABEL = 'Đang xử lý';

export const isKnownBuyerStatus = (value) => Object.hasOwn(BUYER_STATUS_LABELS, value ?? '');

/** The Vietnamese wording of a `buyerStatus`; "Đang xử lý" for an unknown value. */
export const buyerStatusLabel = (value) => (isKnownBuyerStatus(value) ? BUYER_STATUS_LABELS[value] : UNKNOWN_BUYER_STATUS_LABEL);

/** Which payment screen an order gets (ADR-007 D3, D5, D6). */
export const PaymentView = Object.freeze({
  VIETQR: 'vietqr',
  CASH: 'cash',
  /** Paid in full from the wallet: no payment object and `totals.creditTotal` covers the total (backend ADR-089 D4). */
  WALLET: 'wallet',
  CAPTURED: 'captured',
  CANCELED: 'canceled',
  PROCESSING: 'processing',
  UNAVAILABLE: 'unavailable',
});

/** No payment state, no provider and credit covering the total: the order was paid with wallet credit (backend ADR-089 D4). */
export const isPaidWithCredit = (order) => !order?.providerId && !order?.paymentState && order?.creditTotal > 0 && order.total !== null && order.creditTotal >= order.total;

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
  if (isPaidWithCredit(order)) return PaymentView.WALLET;
  if (order.providerId === 'cod') return PaymentView.CASH;
  if (!needsPaymentInstructions(order)) return PaymentView.PROCESSING;
  if (!instructions) return PaymentView.UNAVAILABLE;
  if (instructions.state === PaymentState.CAPTURED) return PaymentView.CAPTURED;
  if (instructions.state === PaymentState.CANCELED) return PaymentView.CANCELED;
  return instructions.state === PaymentState.PENDING_COLLECTION && instructions.qrPayload ? PaymentView.VIETQR : PaymentView.PROCESSING;
}
