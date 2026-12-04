// Storefront search (Epic 10, ADR-030; user decision 2026-12-04 (follow-up 9)). Backend: `GET /search?q=&channelId=&page=&limit=`
// (backend ADR-087 D3, D5, D6; `CatalogSearchController`). The text is 2 to 100 characters, `limit` 1–50, results come from the first
// 1000 only, the page is zero-based, and the route is `404` while the backend switch `store.search.enabled` is off (the default).
// A hit is a catalog product `{ productId, title, handle, subtitle, thumbnail, ownerStoreId, score }`: no price, no stall name. The
// storefront is stall-based, so each distinct `ownerStoreId` is resolved with the built `GET /local-market/stalls?storeId=` (ADR-030 D4).
// URL: `/search?q=&page=`, English names, `page` 1-based (the backend's is zero-based). The typed text lives in the URL and the query
// key only; it is never stored or logged (ADR-030 D7). shared-logic never imports the router: the app passes its search params in.
import { ErrorKind } from '@mnd-market/api-client';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useApiClient } from '../api/storefront-api.js';
import { SEARCH_MAX_LENGTH, useCategories } from '../listings/listings.js';
import { createQueryKeys } from '../query/query-keys.js';
import { fetchStallByStore, stallByStoreKey } from '../stalls/stalls.js';

export const searchKeys = createQueryKeys('search');
/** The backend's lower bound for `q` (backend ADR-087 D5). */
export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_PAGE_SIZE = 20;
/** The backend answers only from the first 1000 results (backend ADR-087 D5). */
export const SEARCH_MAX_RESULTS = 1000;
const MAX_PAGES = SEARCH_MAX_RESULTS / SEARCH_PAGE_SIZE;
const STALE_MS = 60 * 1000;
const STALL_STALE_MS = 5 * 60 * 1000;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/** `value` trimmed and cut to SEARCH_MAX_LENGTH without splitting a character. */
export function cleanSearchText(value) {
  let q = text(value);
  if (q.length <= SEARCH_MAX_LENGTH) return q;
  q = q.slice(0, SEARCH_MAX_LENGTH);
  if (/[\uD800-\uDBFF]$/.test(q)) q = q.slice(0, -1);
  return q.trim();
}

/** A search text the backend accepts (2 to 100 characters after trimming). */
export const isSearchable = (q) => q.length >= SEARCH_MIN_LENGTH && q.length <= SEARCH_MAX_LENGTH;

/** The backend refuses a `categoryId` over 255 characters (backend ADR-094). */
export const SEARCH_CATEGORY_MAX_LENGTH = 255;

/** The store's bound for `minPrice` / `maxPrice` (backend ADR-095: at most 10^15). */
export const SEARCH_PRICE_MAX = 10 ** 15;

/** A price bound as whole VND digits: spaces and thousands dots/commas are dropped; null when empty, not whole digits, or over SEARCH_PRICE_MAX. */
export function cleanPriceBound(value) {
  const digits = text(typeof value === 'number' ? String(value) : value).replace(/[\s.,]/g, '');
  if (!/^\d{1,16}$/.test(digits)) return null;
  const n = Number(digits);
  return n <= SEARCH_PRICE_MAX ? String(n) : null;
}

/**
 * Checks the typed price range with the store's rules (backend ADR-095): each bound empty or whole VND from 0 to 10^15, and the minimum
 * not above the maximum. Returns `{ min, max, error }`, `error` null, 'invalid' (a bound is not a whole non-negative amount) or 'order'.
 */
export function validatePriceRange(minValue, maxValue) {
  const raw = (v) => text(typeof v === 'number' ? String(v) : v);
  const min = cleanPriceBound(minValue);
  const max = cleanPriceBound(maxValue);
  if ((raw(minValue) && min === null) || (raw(maxValue) && max === null)) return { min, max, error: 'invalid' };
  if (min !== null && max !== null && Number(min) > Number(max)) return { min, max, error: 'order' };
  return { min, max, error: null };
}

/** `{ q, page, categoryId, minPrice, maxPrice }` from the URL: `page` is 1-based, at least 1 and at most 50; `categoryId` is a trimmed id or null; a price bound is whole digits or null, and a maximum below the minimum is dropped (an edited URL is repaired, never sent as is). */
export function readSearchParams(searchParams) {
  const raw = Number(searchParams.get('page'));
  const page = Number.isInteger(raw) && raw >= 1 ? Math.min(raw, MAX_PAGES) : 1;
  const categoryId = text(searchParams.get('categoryId')).slice(0, SEARCH_CATEGORY_MAX_LENGTH) || null;
  const minPrice = cleanPriceBound(searchParams.get('minPrice'));
  let maxPrice = cleanPriceBound(searchParams.get('maxPrice'));
  if (minPrice !== null && maxPrice !== null && Number(minPrice) > Number(maxPrice)) maxPrice = null;
  return { q: cleanSearchText(searchParams.get('q') ?? ''), page, categoryId, minPrice, maxPrice };
}

/** A copy of `searchParams` with `q`, `categoryId`, `minPrice`, `maxPrice` and/or `page` applied; an empty value and page 1 are left out. */
export function writeSearchParams(searchParams, changes) {
  const next = new URLSearchParams(searchParams);
  if ('q' in changes) {
    const q = cleanSearchText(changes.q);
    if (q) next.set('q', q);
    else next.delete('q');
  }
  if ('categoryId' in changes) {
    const id = text(changes.categoryId).slice(0, SEARCH_CATEGORY_MAX_LENGTH);
    if (id) next.set('categoryId', id);
    else next.delete('categoryId');
  }
  for (const key of ['minPrice', 'maxPrice']) {
    if (!(key in changes)) continue;
    const bound = cleanPriceBound(changes[key]);
    if (bound !== null) next.set(key, bound);
    else next.delete(key);
  }
  if ('page' in changes) {
    if (changes.page > 1) next.set('page', String(changes.page));
    else next.delete('page');
  }
  return next;
}

/** The results page for a text (the header bar and the home entry navigate here). A text over the limit is cut. */
export function searchPath(q) {
  const clean = cleanSearchText(q);
  return clean ? `/search?q=${encodeURIComponent(clean)}` : '/search';
}

/** A hit price `{ amount, currencyCode }` as whole VND, or null (nothing is shown: never "0 đ"). Another currency stays unshown (phase 1 is VND). */
function hitPrice(price) {
  const amount = price?.amount;
  const whole = (typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= 0) || (typeof amount === 'string' && /^\d+$/.test(amount));
  return whole && price?.currencyCode === 'VND' ? amount : null;
}

/** One backend hit → `{ id, title, subtitle, imageUrl, storeId, price }` (`price` a whole VND amount or null), or null without an ID or a title. The score and handle are not read. */
export function toSearchHit(raw) {
  const id = text(raw?.productId);
  const title = text(raw?.title);
  if (!id || !title) return null;
  const thumbnail = text(raw.thumbnail);
  return { id, title, subtitle: text(raw.subtitle) || null, imageUrl: /^https:\/\//.test(thumbnail) ? thumbnail : null, storeId: text(raw.ownerStoreId) || null, price: hitPrice(raw.price) };
}

/** One page: `{ items, total, pages }`; `page` is 1-based. */
export async function fetchSearch(apiClient, { channelId, q, page = 1, categoryId = null, minPrice = null, maxPrice = null }, { signal } = {}) {
  const { data, meta } = await apiClient.get('/search', { query: { q, channelId, categoryId: categoryId ?? undefined, minPrice: minPrice ?? undefined, maxPrice: maxPrice ?? undefined, page: page - 1, limit: SEARCH_PAGE_SIZE }, signal });
  const items = (Array.isArray(data) ? data : []).map(toSearchHit).filter(Boolean);
  const total = Number.isFinite(meta?.total) && meta.total >= 0 ? meta.total : items.length;
  return { items, total, pages: Math.max(1, Math.ceil(Math.min(total, SEARCH_MAX_RESULTS) / SEARCH_PAGE_SIZE)) };
}

/** What went wrong, for the screen's words (ADR-030 D5): 'unavailable' (`404`, the switch is off), 'invalid' (`400`) or 'failed'. */
export function searchProblem(error) {
  if (!error) return null;
  if (error.kind === ErrorKind.NOT_FOUND) return 'unavailable';
  if (error.kind === ErrorKind.VALIDATION) return 'invalid';
  return 'failed';
}

/** The stalls of a page of hits, by store: `{ id, name }` once known, null when the store is not a stall. */
function useHitStalls(items) {
  const apiClient = useApiClient();
  const storeIds = [...new Set(items.map((hit) => hit.storeId).filter(Boolean))];
  const stalls = useQueries({
    queries: storeIds.map((storeId) => ({ queryKey: stallByStoreKey(storeId), queryFn: ({ signal }) => fetchStallByStore(apiClient, storeId, { signal }), staleTime: STALL_STALE_MS })),
  });
  const byStore = new Map(storeIds.map((storeId, i) => [storeId, stalls[i]]));
  return items.map((hit) => {
    const query = hit.storeId ? byStore.get(hit.storeId) : null;
    return { ...hit, stall: query?.data ? { id: query.data.id, name: query.data.name } : null, stallPending: Boolean(query?.isPending) };
  });
}

/**
 * The whole results page for both apps. `cluster` is the selected cluster (its `salesChannelId` is the channel); `searchParams` and
 * `setSearchParams` come from the router. Nothing is read for a text under 2 characters or without a cluster.
 * `results.status` is one of 'short', 'loading', 'unavailable', 'invalid', 'error', 'empty', 'ready'.
 */
export function useStoreSearch({ cluster, searchParams, setSearchParams, searchDelayMs = 400 }) {
  const apiClient = useApiClient();
  const { q, page, categoryId, minPrice, maxPrice } = readSearchParams(searchParams);
  const channelId = cluster?.salesChannelId ?? null;
  const enabled = Boolean(channelId) && isSearchable(q);
  const query = useQuery({
    queryKey: searchKeys.list({ channelId, q, page, categoryId, minPrice, maxPrice }),
    queryFn: ({ signal }) => fetchSearch(apiClient, { channelId, q, page, categoryId, minPrice, maxPrice }, { signal }),
    enabled,
    staleTime: STALE_MS,
  });

  // The category filter (ADR-034 D4, backend ADR-094): the same category list as the home chips; the choice lives in the URL.
  const categories = useCategories(channelId);
  // Price range (backend ADR-095): whole VND in the URL. There is no region control: the storefront works inside one channel, so
  // `regionId` equal to the channel's region changes nothing and is never sent (ADR-034 D4; brief E12-T04).
  const priceActive = minPrice !== null || maxPrice !== null;
  const clearFilters = () => setSearchParams((prev) => writeSearchParams(prev, { categoryId: '', minPrice: '', maxPrice: '', page: 1 }), { replace: true });

  // The box follows the URL when it changes elsewhere (clear, back); a typing pause or Enter commits it.
  const [draft, setDraft] = useState({ text: q, base: q });
  let value = draft.text;
  if (draft.base !== q) {
    value = q;
    setDraft({ text: q, base: q });
  }
  const commit = (next) => setSearchParams((prev) => writeSearchParams(prev, { q: next, page: 1 }), { replace: true });
  useEffect(() => {
    const clean = cleanSearchText(value);
    if (clean === q) return undefined;
    const timer = setTimeout(() => setSearchParams((prev) => writeSearchParams(prev, { q: clean, page: 1 }), { replace: true }), searchDelayMs);
    return () => clearTimeout(timer);
  }, [value, q, searchDelayMs, setSearchParams]);

  const items = useHitStalls(query.data?.items ?? []);
  const problem = searchProblem(query.error);
  let status;
  if (!enabled) status = 'short';
  else if (query.isPending) status = 'loading';
  else if (problem === 'unavailable') status = 'unavailable';
  else if (problem === 'invalid') status = 'invalid';
  else if (problem) status = 'error';
  else status = items.length === 0 ? 'empty' : 'ready';

  return {
    filters: {
      categories: { items: categories.data ?? [], isLoading: categories.isLoading, selectedId: categoryId, onSelect: (id) => setSearchParams((prev) => writeSearchParams(prev, { categoryId: id ?? '', page: 1 }), { replace: true }) },
      price: { min: minPrice, max: maxPrice, onApply: (min, max) => setSearchParams((prev) => writeSearchParams(prev, { minPrice: min ?? '', maxPrice: max ?? '', page: 1 }), { replace: true }) },
      active: Boolean(categoryId) || priceActive,
      // While the result is empty, the empty state carries the one "Xóa bộ lọc" button (no duplicate).
      onClear: clearFilters,
      showClear: status !== 'empty',
    },
    box: {
      value,
      onChange: (next) => setDraft({ text: next, base: q }),
      onSubmit: () => cleanSearchText(value) !== q && commit(value),
      onClear: () => {
        setDraft({ text: '', base: q });
        if (q) commit('');
      },
    },
    results: {
      status,
      q,
      page,
      filtered: Boolean(categoryId) || priceActive,
      priceFiltered: priceActive,
      onClearFilters: clearFilters,
      pages: query.data?.pages ?? 1,
      total: query.data?.total ?? 0,
      items,
      error: query.error,
      onRetry: () => query.refetch(),
      onPage: (next) => setSearchParams((prev) => writeSearchParams(prev, { page: next })),
    },
  };
}
