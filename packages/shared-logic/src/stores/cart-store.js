// Which backend cart belongs to which stall (ADR-001 D5, D6; ADR-005 D1, D2; Storefront SAD §5.1, §6). The
// backend owns cart lines, prices, and totals; this store keeps each stall's cart ID and, for a guest cart,
// the guest token the backend returned once (sent as `X-Cart-Token`). Persisted as version 2; the token is
// the one credential kept in storage (ADR-005 D2), and it is forgotten when the cart is claimed, replaced,
// or refused. It is never logged.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { safeJsonStorage } from '../storage.js';

export const CART_STORAGE_KEY = 'mnd-market.cart';
export const CART_STORAGE_VERSION = 2;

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
  const cartsByStall = {};
  const entries = persisted?.cartsByStall;
  if (entries && typeof entries === 'object' && !Array.isArray(entries)) {
    for (const [stallId, entry] of Object.entries(entries)) {
      if (isId(stallId) && isId(entry?.cartId)) cartsByStall[stallId] = { cartId: entry.cartId, guestToken: isId(entry.guestToken) ? entry.guestToken : null };
    }
  }
  const currentStallId = isId(persisted?.currentStallId) ? persisted.currentStallId : null;
  return { cartsByStall, currentStallId };
}

const without = (entries, stallId) => {
  const next = { ...entries };
  delete next[stallId];
  return next;
};

export const useCartStore = create(
  persist(
    (set, get) => ({
      cartsByStall: {},
      currentStallId: null,

      /**
       * Records the backend cart for a stall and makes that stall current. `guestToken` only for a guest
       * cart, exactly as `POST /carts/guest` returned it.
       */
      setCart(stallId, cartId, guestToken = null) {
        requireId(stallId, 'stallId');
        requireId(cartId, 'cartId');
        if (guestToken !== null) requireId(guestToken, 'guestToken');
        set({ cartsByStall: { ...get().cartsByStall, [stallId]: { cartId, guestToken } }, currentStallId: stallId });
      },

      /** After a claim: the stall's cart is now the customer's (`cartId` may differ after a merge), with no token. */
      markClaimed(stallId, cartId) {
        requireId(cartId, 'cartId');
        if (!get().cartsByStall[stallId]) return;
        set({ cartsByStall: { ...get().cartsByStall, [stallId]: { cartId, guestToken: null } } });
      },

      /**
       * "Start a new cart" in the stall-switch dialog: forgets the current stall's cart (token included) and
       * makes `stallId` current. Its own earlier cart, if any, is reused.
       */
      startNewCart(stallId) {
        requireId(stallId, 'stallId');
        const { cartsByStall, currentStallId } = get();
        const next = currentStallId && currentStallId !== stallId ? without(cartsByStall, currentStallId) : cartsByStall;
        set({ cartsByStall: next, currentStallId: stallId });
      },

      /** Forgets a stall's cart, e.g. after checkout or when the backend refuses or no longer knows it. */
      forgetCart(stallId) {
        const { cartsByStall, currentStallId } = get();
        if (!(stallId in cartsByStall) && currentStallId !== stallId) return;
        set({ cartsByStall: without(cartsByStall, stallId), currentStallId: currentStallId === stallId ? null : currentStallId });
      },

      /** `{ cartId, guestToken }` for a stall, or null. */
      entryFor(stallId) {
        return get().cartsByStall[stallId] ?? null;
      },

      cartIdFor(stallId) {
        return get().cartsByStall[stallId]?.cartId ?? null;
      },
    }),
    {
      name: CART_STORAGE_KEY,
      version: CART_STORAGE_VERSION,
      storage: safeJsonStorage,
      skipHydration: true,
      partialize: ({ cartsByStall, currentStallId }) => ({ cartsByStall, currentStallId }),
      // Version 1 kept IDs without the guest token, so those carts cannot be reached; no released build wrote it.
      migrate: () => ({}),
      merge: (persisted, current) => ({ ...current, ...sanitize(persisted) }),
    },
  ),
);
