import { afterEach, describe, expect, it, vi } from 'vitest';
import { initSharedLogic, useClusterStore } from './index.js';
import { safeJsonStorage, setStorageBackend } from './storage.js';

const throwing = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

afterEach(() => {
  setStorageBackend(null);
  vi.unstubAllGlobals();
});

describe('safeJsonStorage', () => {
  it('reads null and swallows writes when the backend throws', async () => {
    setStorageBackend(throwing);
    await expect(safeJsonStorage.getItem('k')).resolves.toBeNull();
    await expect(safeJsonStorage.setItem('k', { a: 1 })).resolves.toBeUndefined();
    await expect(safeJsonStorage.removeItem('k')).resolves.toBeUndefined();
  });

  it('works with no localStorage at all (Node, blocked storage)', async () => {
    vi.stubGlobal('localStorage', undefined);
    await expect(safeJsonStorage.getItem('k')).resolves.toBeNull();
    await expect(safeJsonStorage.setItem('k', 1)).resolves.toBeUndefined();
  });

  it('survives a localStorage getter that throws', async () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    try {
      await expect(safeJsonStorage.getItem('k')).resolves.toBeNull();
    } finally {
      delete globalThis.localStorage;
    }
  });

  it('lets the stores keep working in memory when storage fails', async () => {
    await expect(initSharedLogic({ storage: throwing })).resolves.toBeUndefined();
    useClusterStore.getState().selectCluster({ id: 'cl_1', name: 'Cluster', salesChannelId: 'sc_1', regionId: 'reg_1' });
    expect(useClusterStore.getState().cluster?.id).toBe('cl_1');
  });
});
