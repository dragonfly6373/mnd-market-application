// The signed-in session (Storefront SAD §5.1, §12; ADR-004 D4–D6). Memory only: the token and the
// customer ID are never written to storage, so a reload starts anonymous until the buyer signs in again.
import { create } from 'zustand';

export const SessionStatus = Object.freeze({
  ANONYMOUS: 'anonymous',
  SIGNED_IN: 'signed-in',
  EXPIRED: 'expired',
});

export const useSessionStore = create((set, get) => ({
  accessToken: null,
  status: SessionStatus.ANONYMOUS,
  // The buyer's customer from `POST /me/customer` (ADR-004 D6); null until that call succeeds.
  customerId: null,

  signIn(accessToken) {
    if (typeof accessToken !== 'string' || accessToken === '') throw new TypeError('accessToken must be a non-empty string');
    set({ accessToken, status: SessionStatus.SIGNED_IN, customerId: null });
  },

  /** Ignored unless signed in, so a late answer cannot attach a customer to an ended session. */
  setCustomerId(customerId) {
    if (typeof customerId !== 'string' || customerId === '') throw new TypeError('customerId must be a non-empty string');
    if (get().status === SessionStatus.SIGNED_IN) set({ customerId });
  },

  /**
   * A renewed session for the same buyer (the Mini App's silent renewal, ADR-012 D4): replaces the token and
   * keeps the customer ID, so nothing in between looks signed out. Ignored unless signed in.
   */
  renew(accessToken) {
    if (typeof accessToken !== 'string' || accessToken === '') throw new TypeError('accessToken must be a non-empty string');
    if (get().status === SessionStatus.SIGNED_IN) set({ accessToken });
  },

  signOut() {
    set({ accessToken: null, status: SessionStatus.ANONYMOUS, customerId: null });
  },

  /**
   * For the API client's `onUnauthorized({ accessToken })`: expires the session only if that token is
   * still the current one, so a late 401 for an old token cannot sign out a newer session.
   */
  expireSession(accessToken) {
    if (accessToken && get().accessToken === accessToken) set({ accessToken: null, status: SessionStatus.EXPIRED, customerId: null });
  },
}));

/** For the API client's `getAccessToken`. */
export const getAccessToken = () => useSessionStore.getState().accessToken;
