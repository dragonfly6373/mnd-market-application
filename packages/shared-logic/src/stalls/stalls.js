// Stall detail (Storefront SAD §4 J3, §5.4, §8; ADR-001 D9; ADR-003 D6).
// - Profile: `GET /local-market/stalls/{stallId}` (Local Market SAD §8; backend E19-T04, approved, not built).
// - Products: the cluster listings filtered by `stallId` (listings/listings.js), requested in
//   MARKET-REQ-2026-11-23-stall-products (R8), together with `clusterId` on the profile.
//
// PROVISIONAL: the backend has not fixed the profile fields. They are assumed to be its table columns in
// camelCase (`id`, `storeId`, `clusterId`, `displayName`, `buildingBlock`, `unitLabel`, `fulfillmentModes`)
// plus `todayHours` `{ opening, closing }` (`HH:mm`, null when the stall does not open today) and
// `operatingNow`. toStallProfile() is the only code that reads them; change it when E19-T04 lands.
//
// Personal data: the profile may carry `contact.zaloUserId` (after opt-in, E19-T11). It is not read here,
// so it never reaches the query cache, the screen, or a log; Contact via Zalo comes in E02-T11. A merchant
// phone is never read, whatever the response holds (ADR-001 D9).
import { useQuery } from '@tanstack/react-query';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { Fulfillment, useListings } from '../listings/listings.js';
import { useCluster } from '../clusters/clusters.js';
import { useClusterStore } from '../stores/cluster-store.js';

export const stallKeys = createQueryKeys('stall');

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const text = (value) => (typeof value === 'string' ? value.trim() : '');

/** The client route of a stall (Storefront SAD §4). */
export const stallPath = (stallId) => `/stalls/${encodeURIComponent(stallId)}`;

/**
 * One backend stall → `{ id, storeId, clusterId, name, locationLabel, fulfillmentModes, todayHours,
 * operatingNow }`, or null when it cannot be shown. Only these fields are kept.
 */
export function toStallProfile(raw) {
  if (raw === null || typeof raw !== 'object' || !text(raw.id) || !text(raw.displayName)) return null;
  const hours = raw.todayHours;
  return {
    id: text(raw.id),
    storeId: text(raw.storeId) || null,
    clusterId: text(raw.clusterId) || null,
    name: text(raw.displayName),
    // The public location label (block and unit), shown because buyers collect there (Local Market SAD §10).
    locationLabel: [text(raw.buildingBlock), text(raw.unitLabel)].filter(Boolean).join(', '),
    fulfillmentModes: Array.isArray(raw.fulfillmentModes) ? raw.fulfillmentModes.filter((m) => m === Fulfillment.SELF_DELIVERY || m === Fulfillment.PICKUP) : [],
    todayHours: hours && HHMM.test(hours.opening) && HHMM.test(hours.closing) ? { opening: hours.opening, closing: hours.closing } : null,
    operatingNow: raw.operatingNow === true,
  };
}

export async function fetchStall(apiClient, stallId, { signal } = {}) {
  const { data } = await apiClient.get(`/local-market/stalls/${encodeURIComponent(stallId)}`, { signal });
  return toStallProfile(data);
}

/** The public stall profile; a `404` is final (the query client does not retry a 4xx). */
export function useStall(stallId) {
  const apiClient = useApiClient();
  return useQuery({
    queryKey: stallKeys.detail(stallId),
    queryFn: ({ signal }) => fetchStall(apiClient, stallId, { signal }),
    enabled: Boolean(stallId),
  });
}

/**
 * The whole stall screen for both apps: the profile, then its products (all categories and fulfillment
 * modes, paged like the home listings). The products wait for the profile, which names the cluster; the
 * selected cluster is the fallback while the profile lacks `clusterId` (R8).
 * `clusterName` names the stall's own cluster for "Giao trong <cluster>" (ADR-008 D1): the selected
 * cluster's name when it is the same cluster (no request), otherwise the cluster read; null until known.
 * @param {{ stallId: string, fallbackClusterId?: string|null, now?: () => Date }} options `now` is for tests
 * @returns props for `StallHeader` and `ListingResults` from `@mnd-market/ui`
 */
export function useStallDetail({ stallId, fallbackClusterId = null, now }) {
  const stall = useStall(stallId);
  const clusterId = stall.data?.clusterId ?? fallbackClusterId;
  const selected = useClusterStore((state) => state.cluster);
  const ownClusterId = stall.data ? clusterId : null;
  const isSelected = Boolean(ownClusterId && selected?.id === ownClusterId);
  const ownCluster = useCluster(isSelected ? null : ownClusterId);
  const clusterName = isSelected ? selected.name : (ownCluster.data?.id === ownClusterId && ownCluster.data?.name) || null;
  const notFound = stall.error?.kind === ErrorKind.NOT_FOUND;
  const products = useListings({ clusterId, stallId, enabled: Boolean(stall.data), now });
  return {
    stall: {
      data: stall.data ?? null,
      isLoading: stall.isPending,
      // A response the client cannot read is shown as not found, like a 404.
      notFound: notFound || (stall.isSuccess && stall.data === null),
      error: notFound ? null : stall.error,
      onRetry: () => stall.refetch(),
      clusterName,
    },
    products: {
      listings: products.data?.pages.flatMap((page) => page.items),
      isLoading: Boolean(stall.data) && products.isPending && Boolean(clusterId),
      error: products.error,
      onRetry: () => products.refetch(),
      hasMore: Boolean(products.hasNextPage),
      isLoadingMore: products.isFetchingNextPage,
      onLoadMore: () => products.fetchNextPage(),
      filtered: false,
    },
  };
}
