// Mock of `GET /search?q=&channelId=&categoryId=&page=&limit=` (backend ADR-087 D5, built in `CatalogSearchController`; store-api `cd0bc301`), for
// development and tests. It follows the built contract: `q` 2 to 100 characters, `channelId` required, `limit` 1–50, a negative page or
// a page starting past the first 1000 results is `400`; a hit is a catalog product `{ productId, title, handle, subtitle, thumbnail,
// ownerStoreId, categoryIds, score }` (`price` `{ amount, currencyCode } | null`, no stall name; backend ADR-095: `minPrice`/`maxPrice` filter on it; `regionLinked: false` models a channel without a region link: `price` null and a price filter matches nothing). `categoryId` (backend ADR-094; category and, in the backend, its descendants; the mock's tree is flat) filters the matches; `categoryIndex: false` models the time before index `catalog_products/v2` is built: a `categoryId` gives an empty page and `categoryIds` is `[]`. Matching is accent-insensitive and substring-based like the backend (the mock has no
// typo tolerance). `enabled: false` models the backend switch `store.search.enabled` (off by default): the route is `404`. Only the
// products of the stalls in the channel's cluster are found. Fictional data.
import { MOCK_PRODUCTS, MOCK_STALLS, fold } from './listings.mock.js';

/** A search text that matches 45 extra products of one stall, so the results span three pages of 20 (fictional paging fixture). */
export const MOCK_SEARCH_PAGING_QUERY = 'thử nghiệm';
const BULK = Array.from({ length: 45 }, (_, i) => ({ productId: `p_mock_bulk_${String(i + 1).padStart(2, '0')}`, stallId: 'stl_mock_dessert', title: `Món thử nghiệm ${String(i + 1).padStart(2, '0')}` }));

const envelope = (data, meta = null) => ({ data, meta, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });
const withKey = (handler) => (request) =>
  /^pk_\S+$/.test(request.headers.get('X-API-Key') ?? '') ? handler(request) : failure(401, 'UNAUTHORIZED', 'A publishable key is required');

/**
 * @param {{ enabled?: boolean, clusters?: readonly object[], stalls?: readonly object[] }} [options]
 */
export function searchRoutes({ enabled = true, clusters = [], stalls = MOCK_STALLS, categoryIndex = true, regionLinked = true } = {}) {
  return {
    'GET /search': withKey(({ query }) => {
      if (!enabled) return failure(404, 'NOT_FOUND', 'Search is not available');
      const q = (query.get('q') ?? '').trim();
      const channelId = query.get('channelId');
      const page = Number(query.get('page') ?? 0);
      const limit = Number(query.get('limit') ?? 20);
      if (q.length < 2 || q.length > 100 || !channelId) return failure(400, 'VALIDATION', 'Invalid search query');
      if (!Number.isInteger(page) || !Number.isInteger(limit) || page < 0 || limit < 1 || limit > 50 || page * limit > 1000) return failure(400, 'VALIDATION', 'Invalid page or limit');
      const clusterIds = new Set(clusters.filter((c) => c.salesChannelId === channelId).map((c) => c.id));
      if (clusters.length && clusterIds.size === 0) return failure(400, 'VALIDATION', 'Sales channel is not available');
      const categoryId = (query.get('categoryId') ?? '').trim();
      if (categoryId.length > 255) return { status: 400, body: { data: null, meta: null, errors: [{ code: 'VALIDATION_ERROR', message: 'Invalid filter', reason: 'invalidFilter' }] } };
      // Price filters (backend ADR-095): whole bounds, inclusive; negative, over 10^15, min > max or a non-number is 400 invalidFilter. A channel without a region link prices nothing and matches nothing.
      const bound = (name) => {
        const raw = (query.get(name) ?? '').trim();
        return raw === '' ? null : /^\d+(\.\d+)?$/.test(raw) && Number(raw) <= 1e15 ? Number(raw) : Number.NaN;
      };
      const minPrice = bound('minPrice');
      const maxPrice = bound('maxPrice');
      if (Number.isNaN(minPrice) || Number.isNaN(maxPrice) || (minPrice !== null && maxPrice !== null && minPrice > maxPrice)) return { status: 400, body: { data: null, meta: null, errors: [{ code: 'VALIDATION_ERROR', message: 'Invalid filter', reason: 'invalidFilter' }] } };
      const priceFilter = minPrice !== null || maxPrice !== null;
      const needle = fold(q);
      const stallOf = new Map(stalls.filter((s) => !clusterIds.size || clusterIds.has(s.clusterId)).map((s) => [s.id, s]));
      const matching = [...MOCK_PRODUCTS, ...BULK].filter((p) => stallOf.has(p.stallId) && fold(p.title).includes(needle) && (!categoryId || (categoryIndex && p.categoryId === categoryId)) && (!priceFilter || (regionLinked && (minPrice === null || p.amount >= minPrice) && (maxPrice === null || p.amount <= maxPrice))));
      const items = matching.slice(page * limit, page * limit + limit).map((p) => ({
        productId: p.productId,
        title: p.title,
        handle: fold(p.title).replace(/[^a-z0-9]+/g, '-'),
        subtitle: stallOf.get(p.stallId).name,
        thumbnail: null,
        ownerStoreId: stallOf.get(p.stallId).storeId,
        price: regionLinked && p.amount != null ? { amount: p.amount, currencyCode: 'VND' } : null,
        categoryIds: categoryIndex && p.categoryId ? [p.categoryId] : [],
        score: 1,
      }));
      return { body: envelope(items, { total: matching.length, page, limit }) };
    }),
  };
}
