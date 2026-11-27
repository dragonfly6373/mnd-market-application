// Home discovery (Storefront SAD §4 J2, §5.2, §5.3; ADR-001 D11).
// - Listings: `GET /local-market/clusters/{clusterId}/listings?stallId=&q=&categoryId=&at=&fulfillment=&page=&limit=`
//   (Local Market SAD §8, §9; built by backend E19-T04, approved 2026-11-26). Items are `{ productId, title,
//   thumbnail, price, variants, stall { id, name, operatingNow, operatingAt }, fulfillmentModes }`; see
//   toListingCard(), the only code that reads them. The `stallId` filter is backend ADR-051 (the answer to
//   R8) and `variants` backend ADR-057 (R11, ADR-005 D4), both built. `at` is strict `HH:mm`, `q` at most
//   100 characters, `limit` 1–50; `meta.total` counts products before the price check, so a page can hold
//   fewer than `limit` items.
// - Categories: `GET /categories?channelId=&page=&limit=` (Product SAD §3.3; built). Items are
//   `{ id, name, description, handle, parentCategoryId, rank }`.
// - Paging: the backend `meta` is `{ total, page, limit }` with a zero-based page (PaginationMetadata).
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { toMarketTime } from '../utils/time-slot.js';

export const listingKeys = createQueryKeys('listing');
export const categoryKeys = createQueryKeys('category');

/** The backend's fulfillment filter values. */
export const Fulfillment = Object.freeze({ ALL: 'ALL', SELF_DELIVERY: 'SELF_DELIVERY', PICKUP: 'PICKUP' });

export const LISTING_PAGE_SIZE = 20;
/** The longest `q` the backend accepts (E19-T04: at most 100 characters, `400` above). */
export const SEARCH_MAX_LENGTH = 100;
const CATEGORY_LIMIT = 100;
const WHOLE_NUMBER = /^\d+$/;
const text = (value) => (typeof value === 'string' ? value.trim() : '');

/** A whole VND amount, or null: only VND is shown in phase 1 (formatVnd), so another currency stays unpriced. */
function vndAmount(price) {
  const amount = price?.amount;
  const whole = (typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= 0) || (typeof amount === 'string' && WHOLE_NUMBER.test(amount));
  return whole && price?.currencyCode === 'VND' ? amount : null;
}

/** The variants a buyer can order (backend ADR-057), each `{ id, title, price }`; one without a VND price is left out. */
function toVariants(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((v) => ({ id: text(v?.id), title: text(v?.title), price: vndAmount(v?.price) }))
    .filter((v) => v.id && v.price !== null);
}

export function toCategory(raw) {
  if (raw === null || typeof raw !== 'object' || !text(raw.id) || !text(raw.name)) return null;
  return { id: raw.id, name: text(raw.name), handle: text(raw.handle) };
}

/**
 * One listing (backend E19-T04, ADR-051 D4, ADR-057 D1) → the card's fields, or null when it cannot be
 * shown: `productId`, `title`, `thumbnail` (a product image URL, absolute `https`, Product SAD §3.3, or
 * empty), `price` `{ amount, currencyCode }` (the lowest variant price in the region currency, a whole
 * number), `stall` `{ id, name, operatingNow, operatingAt }`, `fulfillmentModes`, and `variants`
 * `[{ id, title, price }]`.
 */
export function toListingCard(raw) {
  if (raw === null || typeof raw !== 'object' || !text(raw.productId) || !text(raw.title) || !text(raw.stall?.id)) return null;
  return {
    id: raw.productId,
    title: text(raw.title),
    imageUrl: /^https:\/\//.test(text(raw.thumbnail)) ? text(raw.thumbnail) : null,
    price: vndAmount(raw.price),
    stallId: raw.stall.id,
    stallName: text(raw.stall.name),
    operatingNow: raw.stall.operatingNow === true,
    // Whether the stall operates at the list's `at` (ADR-051 D4); a closed stall's menu has `false`.
    operatingAt: raw.stall.operatingAt === true,
    fulfillmentModes: Array.isArray(raw.fulfillmentModes) ? raw.fulfillmentModes.filter((m) => m === Fulfillment.SELF_DELIVERY || m === Fulfillment.PICKUP) : [],
    variants: toVariants(raw.variants),
  };
}

/** Whether another page exists after this one. */
export function hasNextPage(meta, page, received) {
  if (meta && Number.isFinite(meta.total) && Number.isFinite(meta.limit)) return (page + 1) * meta.limit < meta.total;
  return received >= LISTING_PAGE_SIZE;
}

/** `value` cut to SEARCH_MAX_LENGTH UTF-16 units without splitting a character, then trimmed. */
function searchText(value) {
  let q = text(value);
  if (q.length <= SEARCH_MAX_LENGTH) return q;
  q = q.slice(0, SEARCH_MAX_LENGTH);
  // A lone high surrogate at the end is half of a character.
  if (/[\uD800-\uDBFF]$/.test(q)) q = q.slice(0, -1);
  return q.trim();
}

/**
 * Filters as the backend expects them: a trimmed `q` of at most SEARCH_MAX_LENGTH (a longer one, from an
 * edited URL, is cut rather than refused), a category id or nothing, a fulfillment value.
 */
export function toListingFilters({ q, categoryId, fulfillment } = {}) {
  return {
    q: searchText(q),
    categoryId: text(categoryId) || null,
    fulfillment: Object.values(Fulfillment).includes(fulfillment) ? fulfillment : Fulfillment.ALL,
  };
}

export async function fetchCategories(apiClient, channelId, { signal } = {}) {
  const { data } = await apiClient.get('/categories', { query: { channelId, page: 0, limit: CATEGORY_LIMIT }, signal });
  return (Array.isArray(data) ? data : []).map(toCategory).filter(Boolean);
}

/**
 * One page of listings. `at` is the market time (`HH:mm`, Asia/Ho_Chi_Minh) the whole list was asked for.
 * @returns {Promise<{ items: object[], page: number, at: string, hasMore: boolean }>}
 */
export async function fetchListingsPage(apiClient, { clusterId, stallId = null, filters, at, page = 0, limit = LISTING_PAGE_SIZE, signal }) {
  const { q, categoryId, fulfillment } = toListingFilters(filters);
  const { data, meta } = await apiClient.get(`/local-market/clusters/${encodeURIComponent(clusterId)}/listings`, {
    query: { stallId: stallId ?? undefined, q: q || undefined, categoryId: categoryId ?? undefined, at, fulfillment, page, limit },
    signal,
  });
  const raw = Array.isArray(data) ? data : [];
  return { items: raw.map(toListingCard).filter(Boolean), page, at, hasMore: hasNextPage(meta, page, raw.length) };
}

/** Categories that have published products on the cluster's sales channel. */
export function useCategories(channelId) {
  const apiClient = useApiClient();
  return useQuery({
    queryKey: categoryKeys.list({ channelId }),
    queryFn: ({ signal }) => fetchCategories(apiClient, channelId, { signal }),
    enabled: Boolean(channelId),
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Listings for a cluster, a page at a time ("load more"). The market time is taken when the first page is
 * requested (including each refetch), and the next pages reuse it, so one list never mixes two times.
 * @param {{ clusterId: string|null, stallId?: string|null, filters?: { q?: string, categoryId?: string|null,
 *   fulfillment?: string }, enabled?: boolean, now?: () => Date }} options `stallId` limits the list to one
 *   stall, shown even while it is closed (backend ADR-051 D2); `now` is for tests
 */
export function useListings({ clusterId, stallId = null, filters, enabled = true, now = () => new Date() }) {
  const apiClient = useApiClient();
  const normalized = toListingFilters(filters);
  return useInfiniteQuery({
    queryKey: listingKeys.list({ clusterId, ...(stallId ? { stallId } : {}), ...normalized }),
    queryFn: ({ pageParam, signal }) =>
      fetchListingsPage(apiClient, { clusterId, stallId, filters: normalized, at: pageParam.at ?? toMarketTime(now()), page: pageParam.page, signal }),
    initialPageParam: { page: 0, at: null },
    getNextPageParam: (last) => (last.hasMore ? { page: last.page + 1, at: last.at } : undefined),
    enabled: enabled && Boolean(clusterId),
  });
}
