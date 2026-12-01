// Cluster discovery (Storefront SAD §4 J1, §5.4). Backend: `GET /local-market/clusters?lat=&lng=` and
// `GET /local-market/clusters/{clusterId}` (Local Market SAD §8; built by backend E19-T04 with ADR-048 D2,
// approved 2026-11-26). A cluster is `{ id, code, name, province, district, ward, addressLine, latitude,
// longitude, coverageRadiusM, salesChannelId, regionId }`, plus `distanceM` with a position; the detail adds
// `adjacent`, which the storefront does not use yet. Without a position the order is by name, with one it
// is nearest first. A cluster the storefront key does not reach is `404`, like an unknown one.
// toClusterSummary() is the only code that reads the fields. The Mini App's `POST /local-market/clusters/nearby`
// (backend ADR-054; built by E02-T28 and E19-T12, not yet on mnd-dev) answers with the same clusters minus
// `distanceM`, and `422`/`503` carrying `reason: LOCATION_TOKEN_INVALID` / `LOCATION_UNAVAILABLE`; used by
// locateNearbyClusters() (E02-T15, E02-T34). Every failure ends in the list by name, whatever its reason.
import { useEffect } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { isValidCluster, useClusterStore } from '../stores/cluster-store.js';

export const clusterKeys = createQueryKeys('cluster');

const collator = new Intl.Collator('vi', { sensitivity: 'base', numeric: true });
const text = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * One backend cluster → `{ id, name, salesChannelId, regionId, area, distanceM }`, or null when it lacks
 * a field the store needs (such a cluster cannot be selected, so it is not shown).
 */
export function toClusterSummary(raw) {
  if (raw === null || typeof raw !== 'object') return null;
  const cluster = { id: raw.id, name: raw.name, salesChannelId: raw.salesChannelId, regionId: raw.regionId };
  if (!isValidCluster(cluster)) return null;
  return {
    ...cluster,
    // The public location label (ward, district); never a buyer's address.
    area: [text(raw.ward), text(raw.district)].filter(Boolean).join(', '),
    distanceM: typeof raw.distanceM === 'number' && Number.isFinite(raw.distanceM) ? raw.distanceM : null,
  };
}

/**
 * Coordinates for the cluster query, rounded to 4 decimals (about 11 m, far below a cluster's coverage
 * radius), or null. The buyer's location is personal data: it is kept only in the in-memory query cache
 * (as part of the query key), never persisted or logged.
 */
export function toLocationQuery(coords) {
  if (!coords) return null;
  const { lat, lng } = coords;
  if (![lat, lng].every((v) => typeof v === 'number' && Number.isFinite(v)) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const round = (v) => Math.round(v * 1e4) / 1e4;
  return { lat: round(lat), lng: round(lng) };
}

/**
 * Clusters for the picker. With coordinates the backend returns only clusters covering the point, nearest
 * first, and that order is kept; without, they are sorted by name in Vietnamese order.
 */
export async function fetchClusters(apiClient, { coords, signal } = {}) {
  const location = toLocationQuery(coords);
  const { data } = await apiClient.get('/local-market/clusters', { query: location ?? undefined, signal });
  const clusters = (Array.isArray(data) ? data : []).map(toClusterSummary).filter(Boolean);
  return location ? clusters : clusters.sort((a, b) => collator.compare(a.name, b.name));
}

/**
 * The clusters covering a Zalo location token, nearest first (backend ADR-054 D1): both tokens go in the body,
 * never in a URL or a header, and the backend's order is kept. The response carries no distance.
 */
export async function fetchNearbyClusters(apiClient, { zaloAccessToken, zaloLocationToken, signal } = {}) {
  const { data } = await apiClient.post('/local-market/clusters/nearby', { zaloAccessToken, zaloLocationToken }, { signal });
  return (Array.isArray(data) ? data : []).map(toClusterSummary).filter(Boolean);
}

/** Why the nearest-first list could not be shown; the picker keeps the list by name in both cases. */
export const NearbyFailure = Object.freeze({ DENIED: 'denied', UNAVAILABLE: 'unavailable' });

/** Rejection of locateNearbyClusters(); `reason` is a NearbyFailure. Carries no token. */
export class NearbyClustersError extends Error {
  constructor(reason, { cause } = {}) {
    super(reason === NearbyFailure.DENIED ? 'The buyer did not share their location' : 'The location could not be used');
    this.name = 'NearbyClustersError';
    this.reason = reason;
    if (cause !== undefined) this.cause = cause;
  }
}

/** The client's whole budget for the request (backend ADR-054 D6: about 6 s before falling back). */
export const NEARBY_TIMEOUT_MS = 6000;

const nonBlank = (value) => typeof value === 'string' && value.trim() !== '';

/**
 * Asks Zalo for a location token, then for the buyer's access token, and sends both at once (a location token
 * is single-use and expires after 2 minutes, Zalo reference §3A). The tokens live only in this call: never
 * stored, cached, put in a URL, or logged (backend ADR-054 D7).
 * @param {object} apiClient
 * @param {{ getLocationToken: () => Promise<string|null>, getAccessToken: () => Promise<string> }} zalo the
 *   Mini App's binding; `getLocationToken()` rejects with `{ denied: true }` when the buyer declines
 * @returns {Promise<Array>} cluster summaries; rejects with a NearbyClustersError
 */
export async function locateNearbyClusters(apiClient, zalo, { timeoutMs = NEARBY_TIMEOUT_MS } = {}) {
  let zaloLocationToken;
  try {
    zaloLocationToken = await zalo.getLocationToken();
  } catch (cause) {
    throw new NearbyClustersError(cause?.denied === true ? NearbyFailure.DENIED : NearbyFailure.UNAVAILABLE);
  }
  // Outside the Zalo app (and in Zalo's development environment) the token is empty.
  if (!nonBlank(zaloLocationToken)) throw new NearbyClustersError(NearbyFailure.UNAVAILABLE);
  let zaloAccessToken;
  try {
    zaloAccessToken = await zalo.getAccessToken();
  } catch {
    throw new NearbyClustersError(NearbyFailure.UNAVAILABLE);
  }
  // Backend ADR-054 D9(c) is unchecked: Zalo may give no access token to a buyer without user-info consent.
  if (!nonBlank(zaloAccessToken)) throw new NearbyClustersError(NearbyFailure.UNAVAILABLE);
  try {
    return await fetchNearbyClusters(apiClient, { zaloAccessToken, zaloLocationToken, signal: AbortSignal.timeout(timeoutMs) });
  } catch (cause) {
    // 400, 422 LOCATION_TOKEN_INVALID, 503 LOCATION_UNAVAILABLE, a timeout, or offline: the list by name.
    // The cause is the client's error (status, codes, request ID), which never holds the request body.
    throw new NearbyClustersError(NearbyFailure.UNAVAILABLE, { cause });
  }
}

/**
 * The Mini App's nearest-first list, run only when the buyer taps: `locate()` asks Zalo and the backend again
 * (a token cannot be reused). A mutation, not a query, so nothing about the call is cached by key; it takes no
 * variables, so the tokens are not kept in the mutation either. `data` is the cluster list; `error.reason`
 * is a NearbyFailure.
 */
export function useNearbyClusters(zalo, { timeoutMs } = {}) {
  const apiClient = useApiClient();
  const mutation = useMutation({ mutationFn: () => locateNearbyClusters(apiClient, zalo, { timeoutMs }) });
  return { ...mutation, locate: () => mutation.mutate() };
}

export async function fetchCluster(apiClient, id, { signal } = {}) {
  const { data } = await apiClient.get(`/local-market/clusters/${encodeURIComponent(id)}`, { signal });
  return toClusterSummary(data);
}

/** @param {{ coords?: { lat: number, lng: number } | null }} [options] */
export function useClusters({ coords } = {}) {
  const apiClient = useApiClient();
  const location = toLocationQuery(coords);
  return useQuery({
    queryKey: clusterKeys.list(location ?? {}),
    queryFn: ({ signal }) => fetchClusters(apiClient, { coords: location, signal }),
  });
}

/**
 * One cluster by ID, cached under `clusterKeys.detail(id)`, the key the selected-cluster check also uses.
 * @param {string|null} clusterId nothing is requested without one
 */
export function useCluster(clusterId) {
  const apiClient = useApiClient();
  return useQuery({
    queryKey: clusterKeys.detail(clusterId),
    queryFn: ({ signal }) => fetchCluster(apiClient, clusterId, { signal }),
    enabled: Boolean(clusterId),
  });
}

/**
 * Applies a re-read of the selected cluster: a 404 removes it (the picker explains why); a changed name,
 * channel, or region is stored; any other failure keeps the selection.
 * @returns {'removed' | 'updated' | 'unchanged'}
 */
export function applySelectedClusterCheck(selectedId, { data, error } = {}) {
  const store = useClusterStore.getState();
  if (!selectedId || store.cluster?.id !== selectedId) return 'unchanged';
  if (error?.kind === ErrorKind.NOT_FOUND) {
    store.removeUnavailableCluster(selectedId);
    return 'removed';
  }
  if (data?.id === selectedId) {
    const { cluster } = store;
    if (data.name !== cluster.name || data.salesChannelId !== cluster.salesChannelId || data.regionId !== cluster.regionId) {
      store.selectCluster(data);
      return 'updated';
    }
  }
  return 'unchanged';
}

/** Re-reads the selected cluster once per app start (and on refocus), and applies the result. */
export function useSelectedClusterCheck() {
  const apiClient = useApiClient();
  const selectedId = useClusterStore((state) => state.cluster?.id ?? null);
  const { data, error } = useQuery({
    queryKey: clusterKeys.detail(selectedId),
    queryFn: ({ signal }) => fetchCluster(apiClient, selectedId, { signal }),
    enabled: selectedId !== null,
  });
  useEffect(() => {
    applySelectedClusterCheck(selectedId, { data, error });
  }, [selectedId, data, error]);
}
