// The web's sign-in binding (ADR-004 D1, D4): the backend's OIDC issuer through oidc-client-ts, by
// Authorization Code with PKCE and a full-page redirect. Only this file imports the library.
//
// Storage: the library's request state (PKCE verifier, state, nonce) lives in sessionStorage under
// `mnd-market.oidc.` for the redirect round trip only; the callback consumes it, and stale entries are
// cleared at start-up. Its user store is in memory, and the user is removed as soon as the ID token has
// been handed to shared-logic. Nothing here logs.
//
// The library is loaded on demand (its own chunk), only when a sign-in starts or completes, or when
// request state is left over to clear, so it never weighs on the first paint (ADR-001 D14).

export const CALLBACK_PATH = '/auth/callback';
export const STATE_PREFIX = 'mnd-market.oidc.';

/**
 * Takes the callback URL (with its `code` and `state`) out of the address bar before anything renders,
 * so the router, the history, and screenshots never see it. Returns the full URL for completeSignIn, or
 * null on any other page.
 */
export function takeCallbackUrl(location = window.location, history = window.history) {
  if (location.pathname !== CALLBACK_PATH) return null;
  const url = location.href;
  history.replaceState(null, '', CALLBACK_PATH);
  return url;
}

/**
 * @param {{ issuer: string, clientId: string }} config from resolveSignInConfig()
 * @param {{ origin?: string, stateStorage?: Storage }} [options] for tests
 */
export function createOidcSignIn({ issuer, clientId }, { origin = window.location.origin, stateStorage = window.sessionStorage, iamAccessToken = false, renewal = null } = {}) {
  let managerPromise = null;
  const getManager = () =>
    (managerPromise ??= import('oidc-client-ts').then(
      ({ InMemoryWebStorage, UserManager, WebStorageStateStore }) =>
        new UserManager({
          authority: issuer,
          client_id: clientId,
          redirect_uri: `${origin}${CALLBACK_PATH}`,
          response_type: 'code',
          scope: 'openid email',
          loadUserInfo: false,
          automaticSilentRenew: false,
          monitorSession: false,
          stateStore: new WebStorageStateStore({ store: stateStorage, prefix: STATE_PREFIX }),
          userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
        }),
    ));
  const hasRequestState = () => {
    try {
      return Object.keys(stateStorage).some((key) => key.startsWith(STATE_PREFIX));
    } catch {
      return false;
    }
  };

  let completion = null;
  return {
    available: true,
    /** The IAM switch (cutover Q3b): `complete` hands over the IAM ACCESS token, and no ID token. OFF: the ID token, as before. */
    iamAccessToken,
    /** The IAM renewal (ADR-036 D3), only with the switch ON; null otherwise. */
    renewal,
    /** Clears request state left by an abandoned sign-in (older than the library's limit). Never rejects. */
    clearStale: () => (hasRequestState() ? getManager().then((manager) => manager.clearStaleState()).catch(() => undefined) : Promise.resolve()),
    /** Leaves the page for the provider; `returnTo` (already a safe path) comes back with the response. */
    start: (returnTo) => getManager().then((manager) => manager.signinRedirect({ state: { returnTo } })),
    /**
     * Completes the redirect once (React may run the caller's effect twice) and returns the ID token (the IAM access token with the switch) and
     * the return path. The library's copy of the user is removed straight away.
     * @param {string} url from takeCallbackUrl()
     * @returns {Promise<{ idToken: string, returnTo: string|undefined } | { accessToken: string, returnTo: string|undefined }>}
     */
    complete(url) {
      completion ??= (async () => {
        const manager = await getManager();
        const user = await manager.signinRedirectCallback(url);
        const result = iamAccessToken ? { accessToken: user.access_token, refreshToken: user.refresh_token, expiresIn: user.expires_in, returnTo: user.state?.returnTo } : { idToken: user.id_token, returnTo: user.state?.returnTo };
        await manager.removeUser();
        return result;
      })();
      return completion;
    },
  };
}

/** The binding for an environment without an issuer (ADR-004 D2): the sign-in page explains it. */
export const UNAVAILABLE_SIGN_IN = Object.freeze({
  available: false,
  iamAccessToken: false,
  renewal: null,
  clearStale: () => Promise.resolve(),
  start: () => Promise.reject(new Error('Sign-in is not configured')),
  complete: () => Promise.reject(new Error('Sign-in is not configured')),
});
