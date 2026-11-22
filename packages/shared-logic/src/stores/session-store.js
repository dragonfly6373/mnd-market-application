// The signed-in session (Storefront SAD §5.1, §12). Memory only: the token is never written to
// storage, so a reload starts anonymous until the platform's sign-in restores it.
import { create } from 'zustand';

export const SessionStatus = Object.freeze({
  ANONYMOUS: 'anonymous',
  SIGNED_IN: 'signed-in',
  EXPIRED: 'expired',
});

export const useSessionStore = create((set, get) => ({
  accessToken: null,
  status: SessionStatus.ANONYMOUS,

  signIn(accessToken) {
    if (typeof accessToken !== 'string' || accessToken === '') throw new TypeError('accessToken must be a non-empty string');
    set({ accessToken, status: SessionStatus.SIGNED_IN });
  },

  signOut() {
    set({ accessToken: null, status: SessionStatus.ANONYMOUS });
  },

  /**
   * For the API client's `onUnauthorized({ accessToken })`: expires the session only if that token is
   * still the current one, so a late 401 for an old token cannot sign out a newer session.
   */
  expireSession(accessToken) {
    if (accessToken && get().accessToken === accessToken) set({ accessToken: null, status: SessionStatus.EXPIRED });
  },
}));

/** For the API client's `getAccessToken`. */
export const getAccessToken = () => useSessionStore.getState().accessToken;
