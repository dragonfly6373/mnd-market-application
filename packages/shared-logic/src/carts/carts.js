// Per-stall carts, kept side by side (ADR-001 D5; ADR-025 D4; ADR-005; Storefront SAD §4 J4, §6).
// Built backend routes (Cart SAD; backend E07-T05): `POST /carts/guest`, `POST /carts`, `GET /carts/current`,
// `POST|PATCH|DELETE /carts/{cartId}/line-items[/{lineItemId}]`, `POST /carts/{cartId}/claim`. Guest requests
// carry `X-Cart-Token`; customer requests the buyer's session (sent by the API client).
// Built (Cart SAD §14; backend ADR-056, E07-T21, our R10): `GET /carts/{cartId}`, `GET /carts/current` and the
// claim return `CartDetailResponse` with `items`, `totals` and `paymentMethods`.
// PROVISIONAL (approved, not built): `fulfillment` on that read (backend ADR-058, E07-T22, our R12), `null` until
// then. toCart() is the only reader of that shape. Every amount shown comes from the latest read (D3); the
// client sends variant IDs and quantities only, never a price.
// Built (backend ADR-084 era, E21-T04, our R41; ADR-027): `GET /me/carts` lists the signed-in buyer's open carts, at most one per
// store: `[{ id, storeId, itemCount, updatedAt }]`, no lines or totals; `itemCount` is the sum of the live line quantities. The
// local pointers stay the cache (and the only list for a guest); a listed cart with no local pointer is restored.
// Built (backend ADR-069, E07-T24, our R21): a refusal carries an additive `reason` on its error entry. A stall
// that is not taking orders refuses a line add or a quantity increase with `409` `stallNotOperating`.
import { useCallback, useEffect, useState } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { toLineBooking } from '../booking/booking.js';
import { fetchStallByStore, stallByStoreKey } from '../stalls/stalls.js';
import { createQueryKeys } from '../query/query-keys.js';
import { useCartStore } from '../stores/cart-store.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { variantOption } from '../utils/format.js';

export const cartKeys = createQueryKeys('cart');

/** The header that proves a guest cart (never logged, never in a URL or query key). */
export const CART_TOKEN_HEADER = 'X-Cart-Token';

const WHOLE_NUMBER = /^\d+(\.0+)?$/;
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const nonEmpty = (value) => text(value) !== '';
/** A whole number, or null (the backend's BigDecimal may arrive as `90000` or `"90000.00"`). */
function whole(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? value : null;
  if (typeof value === 'string' && WHOLE_NUMBER.test(value) && Number.isSafeInteger(Number(value))) return Number(value);
  return null;
}
const vnd = whole;
const quantity = (value) => (whole(value) > 0 ? whole(value) : null);

/**
 * One cart read (Cart SAD §14) → `{ id, storeId, customerId, completed, items, lineCount, totals, paymentMethods,
 * fulfillment, promotion }`, or null. `items[]` is `{ id, productId, variantId, title, variantTitle, imageUrl, quantity,
 * unitPrice }`; `totals` is `{ subtotal, discount, total, complete, incompleteReasons }` (toTotals). Amounts in another currency are left
 * out (phase 1 is VND). `paymentMethods` lists the known provider IDs checkout accepts, in the backend's order
 * (empty for a completed cart, or when none is offered). `fulfillment` is `{ mode, address: { block, unit } | null, note, fee }` or null; `fee` is the stall's flat self-delivery
 * fee in whole VND (backend ADR-093, E07-T32), 0 for pickup, a free stall, or a backend that does not send it.
 */
export function toCart(raw) {
  if (raw === null || typeof raw !== 'object' || !nonEmpty(raw.id)) return null;
  const items = (Array.isArray(raw.items) ? raw.items : [])
    .filter((i) => nonEmpty(i?.id) && nonEmpty(i?.variantId) && quantity(i?.quantity) !== null)
    .map((i) => {
      // ADR-056 D2: `title` is the variant's title when it has one, so the dish name is `productTitle`.
      const title = text(i.productTitle) || text(i.title);
      return {
        id: i.id,
        productId: text(i.productId) || null,
        variantId: i.variantId,
        title,
        // '' when the variant title only repeats the dish name (user decision 2026-12-01).
        variantTitle: variantOption(title, i.variantTitle),
        imageUrl: /^https:\/\//.test(text(i.thumbnail)) ? text(i.thumbnail) : null,
        quantity: quantity(i.quantity),
        unitPrice: (i.currencyCode ?? raw.currencyCode) === 'VND' ? vnd(i.unitPrice) : null,
        // Built (backend E07-T25): the slot and hold expiry of a booking line, `null` on any other line.
        booking: toLineBooking(i.booking),
      };
    });
  const f = raw.fulfillment && typeof raw.fulfillment === 'object' ? raw.fulfillment : null;
  const mode = f && (f.mode === 'SELF_DELIVERY' || f.mode === 'PICKUP') ? f.mode : null;
  return {
    id: raw.id,
    storeId: text(raw.storeId) || null,
    fulfillment: mode
      ? {
          mode,
          address: mode === 'SELF_DELIVERY' && nonEmpty(f.address?.block) && nonEmpty(f.address?.unit) ? { block: text(f.address.block), unit: text(f.address.unit) } : null,
          note: text(f.note),
          fee: mode === 'SELF_DELIVERY' ? (vnd(f.fee) ?? 0) : 0,
        }
      : null,
    paymentMethods: Array.isArray(raw.paymentMethods) ? raw.paymentMethods.filter((m) => m === 'cod' || m === 'vietqr_direct') : [],
    customerId: text(raw.customerId) || null,
    completed: raw.completedAt != null,
    items,
    hasBooking: items.some((i) => i.booking !== null),
    lineCount: items.reduce((sum, i) => sum + i.quantity, 0),
    totals: toTotals(raw.totals, raw.currencyCode),
    promotion: toCartPromotion(raw),
  };
}

/**
 * The code stored on the cart (backend ADR-081 D6, E07-T30): `promotionCode` (or null), `promotionCodeApplied` (it gave a
 * discount in the last recalculation) and `promotionCodeReason` (null when applied; else a refusal reason name).
 * → `{ code, applied, reason }`, or null when the cart holds no code (also for a backend that does not send the fields yet).
 * A code that stops applying stays here with its reason until the buyer removes it.
 */
export function toCartPromotion(raw) {
  const code = text(raw?.promotionCode);
  if (!code) return null;
  const applied = raw.promotionCodeApplied === true;
  return { code, applied, reason: applied ? null : text(raw.promotionCodeReason) || null };
}

/**
 * `CartTotalsResponse` (the cart read's `totals`, `POST …/recalculate`, and the `totals` of the promotion-code routes,
 * backend ADR-081 D1) → `{ subtotal, discount, shipping, credit, total, complete, incompleteReasons }`. `shipping` is the self-delivery fee included in `total` (`shippingTotal`, else `shippingSubtotal`; 0 when none, ADR-093). `credit` is the wallet credit (`creditTotal`, ADR-031; 0 when none). `discount` is the merchandise
 * discount (0 when none or unreadable). Amounts in another currency are null (phase 1 is VND).
 */
export function toTotals(raw, currencyCode = 'VND') {
  const totals = raw && typeof raw === 'object' ? raw : {};
  const isVnd = (totals.currencyCode ?? currencyCode) === 'VND';
  return {
    subtotal: isVnd ? vnd(totals.merchandiseSubtotal) : null,
    discount: isVnd ? (vnd(totals.merchandiseDiscount) ?? 0) : 0,
    shipping: isVnd ? (vnd(totals.shippingTotal) ?? vnd(totals.shippingSubtotal) ?? 0) : 0,
    credit: isVnd ? (vnd(totals.creditTotal) ?? 0) : 0,
    total: isVnd ? vnd(totals.total) : null,
    complete: totals.totalsComplete === true,
    incompleteReasons: Array.isArray(totals.incompleteReasons) ? totals.incompleteReasons.filter((r) => typeof r === 'string') : [],
  };
}

/** One row of `GET /me/carts` → `{ id, storeId, itemCount }`, or null. */
export function toOpenCart(raw) {
  const id = text(raw?.id);
  const storeId = text(raw?.storeId);
  return id && storeId ? { id, storeId, itemCount: whole(raw.itemCount) ?? 0 } : null;
}

export async function fetchOpenCarts(apiClient, { signal } = {}) {
  const { data } = await apiClient.get('/me/carts', { signal });
  return (Array.isArray(data) ? data : []).map(toOpenCart).filter(Boolean);
}

/**
 * Reads the cart again after a change. A read already in flight may predate the change (the cart was just
 * created and is being read while the line is added), and invalidating would only join it, so it is
 * cancelled first.
 */
async function refreshCart(queryClient, cartId) {
  const queryKey = cartKeys.detail(cartId);
  await queryClient.cancelQueries({ queryKey });
  await queryClient.invalidateQueries({ queryKey });
}

/** True for a refusal because the stall is not taking orders: `409` `stallNotOperating` (backend ADR-069 D3). */
export const isStallNotOperating = (error) => Boolean(error?.hasReason?.('stallNotOperating'));

const tokenHeaders = (entry) => (entry?.guestToken ? { [CART_TOKEN_HEADER]: entry.guestToken } : undefined);
const cartPath = (cartId) => `/carts/${encodeURIComponent(cartId)}`;
/** A refusal that means this client can no longer use the cart: gone, or the guest token is no longer valid. */
const lostCart = (error) => error?.kind === ErrorKind.NOT_FOUND || error?.kind === ErrorKind.UNAUTHORIZED || error?.kind === ErrorKind.FORBIDDEN;

/** @param {{ cartId: string, guestToken: string|null }} entry from the cart store */
export async function fetchCart(apiClient, entry, { signal } = {}) {
  const { data } = await apiClient.get(cartPath(entry.cartId), { headers: tokenHeaders(entry), signal });
  return toCart(data);
}

/**
 * The stall's cart, created when it has none (ADR-005 D1): a guest cart when signed out, the customer's
 * current or a new cart when signed in. Makes the stall current. Returns its store entry.
 * @param {{ stall: { id: string, storeId: string }, cluster: { salesChannelId: string, regionId: string } }} target
 */
export async function openCart(apiClient, { stall, cluster }) {
  const store = useCartStore.getState();
  const existing = store.entryFor(stall.id);
  if (existing) {
    if (store.currentStallId !== stall.id) store.setCart(stall.id, existing.cartId, existing.guestToken);
    return existing;
  }
  if (!nonEmpty(stall?.storeId) || !nonEmpty(cluster?.salesChannelId) || !nonEmpty(cluster?.regionId)) throw new TypeError('openCart needs the stall store and the cluster channel and region');
  const scope = { storeId: stall.storeId, regionId: cluster.regionId, salesChannelId: cluster.salesChannelId };
  const { status, customerId } = useSessionStore.getState();
  if (status === SessionStatus.SIGNED_IN && customerId) {
    let cartId;
    try {
      ({ data: { id: cartId } } = await apiClient.get('/carts/current', { query: { customerId, ...scope } }));
    } catch (error) {
      if (error?.kind !== ErrorKind.NOT_FOUND) throw error;
      ({ data: { id: cartId } } = await apiClient.post('/carts', { customerId, ...scope }));
    }
    useCartStore.getState().setCart(stall.id, cartId);
  } else {
    const { data } = await apiClient.post('/carts/guest', scope);
    useCartStore.getState().setCart(stall.id, data.cart.id, data.accessToken);
  }
  return useCartStore.getState().entryFor(stall.id);
}

/** Adds a variant to the stall's cart; a cart this client lost is forgotten and replaced once. */
export async function addToStallCart(apiClient, { stall, cluster, variantId, quantity = 1, slotId = null }) {
  // A booking line is the hold of a slot (ADR-017 D4): `slotId` goes only with a bookable variant, and never a price (ADR-001 D5).
  const body = slotId ? { variantId, quantity, slotId } : { variantId, quantity };
  const addLine = (entry) => apiClient.post(`${cartPath(entry.cartId)}/line-items`, body, { headers: tokenHeaders(entry) });
  let entry = await openCart(apiClient, { stall, cluster });
  try {
    await addLine(entry);
  } catch (error) {
    if (!lostCart(error)) throw error;
    useCartStore.getState().forgetCart(stall.id);
    entry = await openCart(apiClient, { stall, cluster });
    await addLine(entry);
  }
  return entry;
}

/** Changes a line's quantity; an increase the stall refuses because it is not taking orders fails with `stallNotOperating`. */
export async function setLineQuantity(apiClient, entry, lineItemId, quantity) {
  await apiClient.patch(`${cartPath(entry.cartId)}/line-items/${encodeURIComponent(lineItemId)}`, { quantity }, { headers: tokenHeaders(entry) });
}

export async function removeLine(apiClient, entry, lineItemId) {
  await apiClient.delete(`${cartPath(entry.cartId)}/line-items/${encodeURIComponent(lineItemId)}`, { headers: tokenHeaders(entry) });
}

/**
 * ADR-005 D5: claims every guest cart held, once `customerId` is known. A claimed cart keeps the returned
 * (merged or converted) cart ID without a token; a refused one is forgotten; a failed one is kept for later.
 * @returns {Promise<{ claimed: number, forgotten: number, kept: number }>}
 */
export async function claimGuestCarts(apiClient, customerId) {
  const result = { claimed: 0, forgotten: 0, kept: 0 };
  for (const [stallId, entry] of Object.entries(useCartStore.getState().cartsByStall)) {
    if (!entry.guestToken) continue;
    try {
      const { data } = await apiClient.post(`${cartPath(entry.cartId)}/claim`, { customerId }, { headers: tokenHeaders(entry) });
      useCartStore.getState().markClaimed(stallId, nonEmpty(data?.id) ? data.id : entry.cartId);
      result.claimed += 1;
    } catch (error) {
      if (lostCart(error)) {
        useCartStore.getState().forgetCart(stallId);
        result.forgotten += 1;
      } else result.kept += 1;
    }
  }
  return result;
}

/**
 * The stall's cart, read from the backend. A cart the backend no longer gives this client is forgotten.
 * Defaults to the current stall.
 */
export function useCart(stallId) {
  const apiClient = useApiClient();
  const currentStallId = useCartStore((state) => state.currentStallId);
  const id = stallId ?? currentStallId;
  const entry = useCartStore((state) => (id ? (state.cartsByStall[id] ?? null) : null));
  const query = useQuery({
    queryKey: cartKeys.detail(entry?.cartId ?? null),
    queryFn: ({ signal }) => fetchCart(apiClient, entry, { signal }),
    enabled: Boolean(entry),
  });
  useEffect(() => {
    if (entry && (lostCart(query.error) || query.data?.completed)) useCartStore.getState().forgetCart(id);
  }, [entry, query.error, query.data, id]);
  return { stallId: id, entry, ...query };
}

/**
 * Every cart this client holds, one per stall, each read from the backend (ADR-025 D4, D5; ADR-027). A cart the backend no
 * longer gives this client, or a completed one, is forgotten. When signed in, the buyer's open carts are listed too
 * (`GET /me/carts`) for the header count. `count` is the sum of quantities over all carts (the header badge; a cart not read yet counts the list's
 * `itemCount`); the client never adds prices across stalls.
 * @returns {{ carts: Array<{ stallId: string, entry: object, data: object|null, isPending: boolean, error: unknown, refetch: Function }>, count: number }}
 */
export function useAllCarts() {
  const apiClient = useApiClient();
  const signedIn = useSessionStore((state) => state.status) === SessionStatus.SIGNED_IN;
  const cartsByStall = useCartStore((state) => state.cartsByStall);
  const stallIds = Object.keys(cartsByStall);
  const open = useQuery({ queryKey: cartKeys.list({ open: true }), queryFn: ({ signal }) => fetchOpenCarts(apiClient, { signal }), enabled: signedIn });
  const listed = signedIn ? (open.data ?? []) : [];
  const results = useQueries({
    queries: stallIds.map((stallId) => {
      const entry = cartsByStall[stallId];
      return { queryKey: cartKeys.detail(entry.cartId), queryFn: ({ signal }) => fetchCart(apiClient, entry, { signal }) };
    }),
  });
  const carts = stallIds.map((stallId, index) => ({ stallId, entry: cartsByStall[stallId], ...results[index] }));
  const lostKey = carts.map((c) => (lostCart(c.error) || c.data?.completed ? c.stallId : '')).join('|');
  useEffect(() => {
    for (const id of lostKey.split('|').filter(Boolean)) useCartStore.getState().forgetCart(id);
  }, [lostKey]);
  const itemCounts = new Map(listed.map((cart) => [cart.id, cart.itemCount]));
  const count = carts.reduce((sum, c) => sum + (c.data?.lineCount ?? itemCounts.get(c.entry.cartId) ?? 0), 0);
  return { carts, count };
}

/**
 * Called once in each app shell (ADR-027): when signed in, reads the buyer's open carts (`GET /me/carts`) afresh and restores
 * each one this device has no pointer for (a new device, cleared storage) once its stall is known from its store. A cart is
 * restored at most once per session of the shell, so one the buyer finished or removed is never brought back by a stale list.
 */
export function useRestoreOpenCarts() {
  const apiClient = useApiClient();
  const signedIn = useSessionStore((state) => state.status) === SessionStatus.SIGNED_IN;
  const [handled] = useState(() => new Set());
  const open = useQuery({ queryKey: cartKeys.list({ open: true }), queryFn: ({ signal }) => fetchOpenCarts(apiClient, { signal }), enabled: signedIn, refetchOnMount: 'always' });
  const fresh = signedIn && open.isFetchedAfterMount && !open.isFetching ? (open.data ?? []) : [];
  const pending = fresh.filter((cart) => !handled.has(cart.id));
  const stalls = useQueries({
    queries: pending.map((cart) => ({ queryKey: stallByStoreKey(cart.storeId), queryFn: ({ signal }) => fetchStallByStore(apiClient, cart.storeId, { signal }) })),
  });
  const restoreKey = pending.map((cart, index) => (stalls[index].data?.id ? `${stalls[index].data.id}=${cart.id}` : '')).join('|');
  useEffect(() => {
    for (const pair of restoreKey.split('|').filter(Boolean)) {
      const [stallId, cartId] = pair.split('=');
      handled.add(cartId);
      useCartStore.getState().restoreCart(stallId, cartId);
    }
  }, [restoreKey, handled]);
}

/**
 * Adding from a stall page. Another stall's cart is kept as it is (ADR-025 D4, M-A): the stall's own cart is opened
 * or reused and becomes the current one.
 * @returns {{ add: (args: { stall, cluster, variantId }) => Promise<{ ok: boolean, error?: unknown }>,
 *   pendingVariantId: string|null, error: unknown, clearError: () => void }}
 */
export function useAddToCart() {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const [pendingVariantId, setPending] = useState(null);
  const [error, setError] = useState(null);

  const add = useCallback(
    async ({ stall, cluster, variantId, quantity = 1, slotId = null }) => {
      setError(null);
      setPending(variantId);
      try {
        const entry = await addToStallCart(apiClient, { stall, cluster, variantId, quantity, slotId });
        await refreshCart(queryClient, entry.cartId);
        return { ok: true };
      } catch (reason) {
        setError(reason);
        return { ok: false, error: reason };
      } finally {
        setPending(null);
      }
    },
    [apiClient, queryClient],
  );

  return { add, pendingVariantId, error, clearError: () => setError(null) };
}

/** Changing or removing lines of the current stall's cart; each change is followed by a fresh read (D3). */
export function useCartLineActions(entry) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const [pendingLineId, setPending] = useState(null);
  const [error, setError] = useState(null);

  /** Runs one line action; resolves to whether it succeeded (the cart is read again either way). */
  const run = async (lineItemId, action) => {
    setError(null);
    setPending(lineItemId);
    try {
      await action();
      return true;
    } catch (reason) {
      setError(reason);
      return false;
    } finally {
      setPending(null);
      await refreshCart(queryClient, entry.cartId);
    }
  };

  return {
    setQuantity: (lineItemId, quantity) => run(lineItemId, () => (quantity > 0 ? setLineQuantity(apiClient, entry, lineItemId, quantity) : removeLine(apiClient, entry, lineItemId))),
    remove: (lineItemId) => run(lineItemId, () => removeLine(apiClient, entry, lineItemId)),
    pendingLineId,
    error,
  };
}

/**
 * Called once in each app shell: claims the guest carts when the session's customer appears (ADR-004 D7,
 * ADR-005 D5), then re-reads the carts.
 */
export function useGuestCartClaim() {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const customerId = useSessionStore((state) => (state.status === SessionStatus.SIGNED_IN ? state.customerId : null));
  useEffect(() => {
    if (!customerId) return;
    claimGuestCarts(apiClient, customerId).then(({ claimed, forgotten }) => {
      if (claimed || forgotten) queryClient.invalidateQueries({ queryKey: cartKeys.all });
    });
  }, [apiClient, queryClient, customerId]);
}
