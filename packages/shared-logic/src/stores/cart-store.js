// Which backend cart belongs to which stall (ADR-001 D5, D6; Storefront SAD §5.1, §6). The backend
// owns cart lines, prices, and totals; this store keeps only IDs. Persisted.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { safeJsonStorage } from '../storage.js';

export const CART_STORAGE_KEY = 'mnd-market.cart';

const isId = (value) => typeof value === 'string' && value.trim() !== '';

function requireId(value, label) {
  if (!isId(value)) throw new TypeError(`${label} must be a non-empty string`);
}

/**
 * True when adding an item from `targetStallId` must first ask the buyer (ADR-001 D6): the current
 * cart belongs to another stall and still has lines. `currentLineCount` comes from the backend cart.
 */
export function needsStallSwitchConfirmation({ currentStallId, targetStallId, currentLineCount }) {
  return isId(currentStallId) && currentStallId !== targetStallId && Number(currentLineCount) > 0;
}

function sanitize(persisted) {
  const cartIdByStall = {};
  const entries = persisted?.cartIdByStall;
  if (entries && typeof entries === 'object' && !Array.isArray(entries)) {
    for (const [stallId, cartId] of Object.entries(entries)) if (isId(stallId) && isId(cartId)) cartIdByStall[stallId] = cartId;
  }
  const currentStallId = isId(persisted?.currentStallId) ? persisted.currentStallId : null;
  return { cartIdByStall, currentStallId };
}

export const useCartStore = create(
  persist(
    (set, get) => ({
      cartIdByStall: {},
      currentStallId: null,

      /** Records the backend cart for a stall and makes that stall current. */
      setCart(stallId, cartId) {
        requireId(stallId, 'stallId');
        requireId(cartId, 'cartId');
        set({ cartIdByStall: { ...get().cartIdByStall, [stallId]: cartId }, currentStallId: stallId });
      },

      /**
       * "Start a new cart" in the stall-switch dialog: drops the pointer to the current stall's cart
       * and makes `stallId` current. Its own earlier cart, if any, is reused.
       */
      startNewCart(stallId) {
        requireId(stallId, 'stallId');
        const { cartIdByStall, currentStallId } = get();
        const next = { ...cartIdByStall };
        if (currentStallId && currentStallId !== stallId) delete next[currentStallId];
        set({ cartIdByStall: next, currentStallId: stallId });
      },

      /** Forgets a stall's cart, e.g. after checkout or when the backend no longer knows it. */
      forgetCart(stallId) {
        const { cartIdByStall, currentStallId } = get();
        if (!(stallId in cartIdByStall) && currentStallId !== stallId) return;
        const next = { ...cartIdByStall };
        delete next[stallId];
        set({ cartIdByStall: next, currentStallId: currentStallId === stallId ? null : currentStallId });
      },

      cartIdFor(stallId) {
        return get().cartIdByStall[stallId] ?? null;
      },
    }),
    {
      name: CART_STORAGE_KEY,
      version: 1,
      storage: safeJsonStorage,
      skipHydration: true,
      partialize: ({ cartIdByStall, currentStallId }) => ({ cartIdByStall, currentStallId }),
      migrate: () => ({}),
      merge: (persisted, current) => ({ ...current, ...sanitize(persisted) }),
    },
  ),
);
