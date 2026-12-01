// Per-stall carts (ADR-001 D5, D6; ADR-005; Storefront SAD §4 J4, §6).
// Built backend routes (Cart SAD; backend E07-T05): `POST /carts/guest`, `POST /carts`, `GET /carts/current`,
// `POST|PATCH|DELETE /carts/{cartId}/line-items[/{lineItemId}]`, `POST /carts/{cartId}/claim`. Guest requests
// carry `X-Cart-Token`; customer requests the buyer's session (sent by the API client).
// Built (Cart SAD §14; backend ADR-056, E07-T21, our R10): `GET /carts/{cartId}`, `GET /carts/current` and the
// claim return `CartDetailResponse` with `items`, `totals` and `paymentMethods`.
// PROVISIONAL (approved, not built): `fulfillment` on that read (backend ADR-058, E07-T22, our R12), `null` until
// then. toCart() is the only reader of that shape. Every amount shown comes from the latest read (D3); the
// client sends variant IDs and quantities only, never a price.
// PROVISIONAL (our R21, not answered): the built cart (backend E07-T19) refuses a line add or a quantity increase
// for a stall that is not taking orders with `409 DOMAIN_CONFLICT`, its reason only in the message. Until a
// `reason` arrives, a `409` without one is explained by reading the stall profile (explainStallConflict()).
import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { needsStallSwitchConfirmation, useCartStore } from '../stores/cart-store.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { fetchStall, fetchStallByStore, stallKeys } from '../stalls/stalls.js';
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
 * fulfillment }`, or null. `items[]` is `{ id, productId, variantId, title, variantTitle, imageUrl, quantity,
 * unitPrice }`; `totals` is `{ subtotal, total, complete, incompleteReasons }`. Amounts in another currency are left
 * out (phase 1 is VND). `paymentMethods` lists the known provider IDs checkout accepts, in the backend's order
 * (empty for a completed cart, or when none is offered). PROVISIONAL (backend ADR-058 D5): `fulfillment` is
 * `{ mode, address: { block, unit } | null, note }` or null.
 */
export function toCart(raw) {
  if (raw === null || typeof raw !== 'object' || !nonEmpty(raw.id)) return null;
  const isVnd = raw.currencyCode === 'VND';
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
      };
    });
  const totals = raw.totals && typeof raw.totals === 'object' ? raw.totals : {};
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
        }
      : null,
    paymentMethods: Array.isArray(raw.paymentMethods) ? raw.paymentMethods.filter((m) => m === 'cod' || m === 'vietqr_direct') : [],
    customerId: text(raw.customerId) || null,
    completed: raw.completedAt != null,
    items,
    lineCount: items.reduce((sum, i) => sum + i.quantity, 0),
    totals: {
      subtotal: isVnd ? vnd(totals.merchandiseSubtotal) : null,
      total: isVnd ? vnd(totals.total) : null,
      complete: totals.totalsComplete === true,
      incompleteReasons: Array.isArray(totals.incompleteReasons) ? totals.incompleteReasons.filter((r) => typeof r === 'string') : [],
    },
  };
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

/** A stall that is not taking orders refused the cart change (backend ADR-047 D8; told apart per our R21). */
export class StallNotOperatingError extends Error {
  constructor(cause) {
    super('The stall is not taking orders now', { cause });
    this.name = 'StallNotOperatingError';
    this.kind = ErrorKind.CONFLICT;
  }
}

/** True for a refusal because the stall is not taking orders, by its reason (R21) or as explained here. */
export const isStallNotOperating = (error) => error instanceof StallNotOperatingError || Boolean(error?.hasReason?.('stallNotOperating'));

/**
 * PROVISIONAL (our R21): the stall profile, read to explain a cart refusal that carries no reason. `closed` is true
 * when the profile is `404` or says the stall is not operating now; `stall` is the profile when it was read.
 * Any other failure leaves both unknown (`closed: false`, `stall: null`), so the caller keeps its own error.
 * @param {() => Promise<object|null>} read
 * @returns {Promise<{ closed: boolean, stall: object|null }>}
 */
export async function checkStall(read) {
  try {
    const stall = await read();
    return { closed: stall ? !stall.operatingNow : false, stall };
  } catch (error) {
    return { closed: error?.kind === ErrorKind.NOT_FOUND, stall: null };
  }
}

/** A `409` the backend sent without a reason: the built cart's refusals until our R21 is answered. */
export const isUnexplainedConflict = (error) => error?.kind === ErrorKind.CONFLICT && !(error.errors ?? []).some((entry) => entry.reason);

/** A cart change refused with an unexplained `409` → StallNotOperatingError when the stall is closed, else the error. */
async function explainStallConflict(error, readStall) {
  if (!isUnexplainedConflict(error)) return error;
  const { closed } = await checkStall(readStall);
  return closed ? new StallNotOperatingError(error) : error;
}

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
export async function addToStallCart(apiClient, { stall, cluster, variantId, quantity = 1 }) {
  const addLine = (entry) => apiClient.post(`${cartPath(entry.cartId)}/line-items`, { variantId, quantity }, { headers: tokenHeaders(entry) });
  let entry = await openCart(apiClient, { stall, cluster });
  try {
    try {
      await addLine(entry);
    } catch (error) {
      if (!lostCart(error)) throw error;
      useCartStore.getState().forgetCart(stall.id);
      entry = await openCart(apiClient, { stall, cluster });
      await addLine(entry);
    }
  } catch (error) {
    throw await explainStallConflict(error, () => fetchStall(apiClient, stall.id));
  }
  return entry;
}

/** Changes a line's quantity; an increase the stall refuses because it is not taking orders → StallNotOperatingError. */
export async function setLineQuantity(apiClient, entry, lineItemId, quantity) {
  try {
    await apiClient.patch(`${cartPath(entry.cartId)}/line-items/${encodeURIComponent(lineItemId)}`, { quantity }, { headers: tokenHeaders(entry) });
  } catch (error) {
    throw await explainStallConflict(error, async () => {
      const cart = await fetchCart(apiClient, entry);
      return cart?.storeId ? fetchStallByStore(apiClient, cart.storeId) : null;
    });
  }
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
 * Adding from a stall page, with the stall-switch dialog (ADR-001 D6, ADR-005 D6). `confirmSwitch` gets
 * `{ currentStallName, targetStallName }` and resolves true for "Start a new cart".
 * @returns {{ add: (args: { stall, cluster, variantId }) => Promise<{ ok: boolean, kept?: boolean, error?: unknown }>,
 *   pendingVariantId: string|null, error: unknown, clearError: () => void }}
 */
export function useAddToCart({ confirmSwitch }) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const [pendingVariantId, setPending] = useState(null);
  const [error, setError] = useState(null);

  const add = useCallback(
    async ({ stall, cluster, variantId }) => {
      setError(null);
      setPending(variantId);
      try {
        const { currentStallId } = useCartStore.getState();
        const currentEntry = currentStallId && currentStallId !== stall.id ? useCartStore.getState().entryFor(currentStallId) : null;
        if (currentEntry) {
          const current = await queryClient
            .fetchQuery({ queryKey: cartKeys.detail(currentEntry.cartId), queryFn: ({ signal }) => fetchCart(apiClient, currentEntry, { signal }) })
            .catch(() => null);
          if (needsStallSwitchConfirmation({ currentStallId, targetStallId: stall.id, currentLineCount: current?.lineCount ?? 0 })) {
            const other = await queryClient
              .fetchQuery({ queryKey: stallKeys.detail(currentStallId), queryFn: ({ signal }) => fetchStall(apiClient, currentStallId, { signal }) })
              .catch(() => null);
            const replace = await confirmSwitch({ currentStallName: other?.name ?? '', targetStallName: stall.name });
            if (!replace) return { ok: false, kept: true };
            useCartStore.getState().startNewCart(stall.id);
          }
        }
        const entry = await addToStallCart(apiClient, { stall, cluster, variantId });
        await refreshCart(queryClient, entry.cartId);
        return { ok: true };
      } catch (reason) {
        setError(reason);
        return { ok: false, error: reason };
      } finally {
        setPending(null);
      }
    },
    [apiClient, queryClient, confirmSwitch],
  );

  return { add, pendingVariantId, error, clearError: () => setError(null) };
}

/** Changing or removing lines of the current stall's cart; each change is followed by a fresh read (D3). */
export function useCartLineActions(entry) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const [pendingLineId, setPending] = useState(null);
  const [error, setError] = useState(null);

  const run = async (lineItemId, action) => {
    setError(null);
    setPending(lineItemId);
    try {
      await action();
    } catch (reason) {
      setError(reason);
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
