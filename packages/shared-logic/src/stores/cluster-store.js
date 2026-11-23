// The buyer's selected residential cluster (Storefront SAD §5.1, J1). Persisted: id, name, and the
// cluster's salesChannelId and regionId (backend ADR-048 D2). No key: the storefront key is app
// configuration (ADR-003 D2, config/storefront-config.js).
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { safeJsonStorage } from '../storage.js';

export const CLUSTER_STORAGE_KEY = 'mnd-market.cluster';
// Version 1 (E01-T04) held a per-cluster publishable key. It is dropped, not migrated: the buyer picks
// the cluster again (ADR-003 D2).
export const CLUSTER_STORAGE_VERSION = 2;

const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';

/** A cluster is usable only with an id, a name, a salesChannelId, and a regionId. */
export function isValidCluster(cluster) {
  return (
    cluster !== null &&
    typeof cluster === 'object' &&
    isNonEmptyString(cluster.id) &&
    isNonEmptyString(cluster.name) &&
    isNonEmptyString(cluster.salesChannelId) &&
    isNonEmptyString(cluster.regionId)
  );
}

const pick = ({ id, name, salesChannelId, regionId }) => ({ id, name, salesChannelId, regionId });

export const useClusterStore = create(
  persist(
    (set, get) => ({
      cluster: null,
      // { name } of a selected cluster the backend no longer returns, for the picker to explain once.
      // In memory only: partialize persists `cluster` alone.
      removedCluster: null,
      selectCluster(cluster) {
        if (!isValidCluster(cluster)) throw new TypeError('A cluster needs an id, a name, a salesChannelId, and a regionId');
        set({ cluster: pick(cluster), removedCluster: null });
      },
      clearCluster() {
        set({ cluster: null });
      },
      /** The backend answered 404 for the selected cluster: drop it, and remember its name for the notice. */
      removeUnavailableCluster(id) {
        const { cluster } = get();
        if (cluster?.id === id) set({ cluster: null, removedCluster: { name: cluster.name } });
      },
      dismissRemovedCluster() {
        set({ removedCluster: null });
      },
    }),
    {
      name: CLUSTER_STORAGE_KEY,
      version: CLUSTER_STORAGE_VERSION,
      storage: safeJsonStorage,
      skipHydration: true,
      partialize: ({ cluster }) => ({ cluster }),
      // Saved state from another version, or anything malformed, is dropped.
      migrate: () => ({}),
      merge: (persisted, current) =>
        isValidCluster(persisted?.cluster) ? { ...current, cluster: pick(persisted.cluster) } : current,
    },
  ),
);
