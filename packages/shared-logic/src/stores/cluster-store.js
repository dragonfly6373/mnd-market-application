// The buyer's selected residential cluster (Storefront SAD §5.1, J1). Persisted: id, name, and the
// cluster channel's publishable key, which the API client sends as X-API-Key (ADR-001 D4).
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { safeJsonStorage } from '../storage.js';

export const CLUSTER_STORAGE_KEY = 'mnd-market.cluster';

const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';

/** A cluster is usable only with an id, a name, and a publishable key. */
export function isValidCluster(cluster) {
  return (
    cluster !== null &&
    typeof cluster === 'object' &&
    isNonEmptyString(cluster.id) &&
    isNonEmptyString(cluster.name) &&
    isNonEmptyString(cluster.publishableKey) &&
    cluster.publishableKey.startsWith('pk_')
  );
}

const pick = ({ id, name, publishableKey }) => ({ id, name, publishableKey });

export const useClusterStore = create(
  persist(
    (set) => ({
      cluster: null,
      selectCluster(cluster) {
        if (!isValidCluster(cluster)) throw new TypeError('A cluster needs an id, a name, and a pk_ publishable key');
        set({ cluster: pick(cluster) });
      },
      clearCluster() {
        set({ cluster: null });
      },
    }),
    {
      name: CLUSTER_STORAGE_KEY,
      version: 1,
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

/** For the API client's `getApiKey`. */
export const getSelectedApiKey = () => useClusterStore.getState().cluster?.publishableKey ?? null;
