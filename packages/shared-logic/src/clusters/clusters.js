// Cluster discovery (Storefront SAD §4 J1, §5.4). Backend: `GET /local-market/clusters?lat=&lng=` and
// `GET /local-market/clusters/{clusterId}` (Local Market SAD §8; built by backend E19-T04 with ADR-048 D2,
// approved 2026-11-26). A cluster is `{ id, code, name, province, district, ward, addressLine, latitude,
// longitude, coverageRadiusM, salesChannelId, regionId }`, plus `distanceM` with a position; the detail adds
// `adjacent`, which the storefront does not use yet. Without a position the order is by name, with one it
// is nearest first. A cluster the storefront key does not reach is `404`, like an unknown one.
// toClusterSummary() is the only code that reads the fields. Still PROVISIONAL: the Mini App's
// `POST /local-market/clusters/nearby` (E19-T12, not built).
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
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
