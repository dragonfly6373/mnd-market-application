// Safe persistence for the two persisted stores (Storefront SAD §5.1). Storage can be missing,
// blocked, full, or hold someone else's data, so every access is wrapped and a failure means "no
// saved state", never a crash. Apps on another platform (the Zalo Mini App) pass their own
// localStorage-like backend to `initSharedLogic`.

const browserStorage = () => globalThis.localStorage;
let resolveBackend = browserStorage;

/** Sets the backend: an object with getItem/setItem/removeItem. `null` restores the browser default. */
export function setStorageBackend(backend) {
  resolveBackend = backend ? () => backend : browserStorage;
}

function backend() {
  try {
    return resolveBackend() ?? null;
  } catch {
    return null;
  }
}

/**
 * A zustand `persist` storage that reads and writes JSON through the current backend and never throws.
 * Corrupt or unreadable values read as `null`.
 */
export const safeJsonStorage = {
  async getItem(name) {
    try {
      const raw = await backend()?.getItem(name);
      return typeof raw === 'string' ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  async setItem(name, value) {
    try {
      await backend()?.setItem(name, JSON.stringify(value));
    } catch {
      // Full or blocked storage: the app keeps working with in-memory state.
    }
  },
  async removeItem(name) {
    try {
      await backend()?.removeItem(name);
    } catch {
      // Same as above.
    }
  },
};
