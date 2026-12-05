// Buyer web: renewing the IAM access token with the `market-web` refresh token (ADR-036 D3; IAM note 2026-12-05
// `market-web-refresh-token`; user decision 2026-12-05 item 11). Behind VITE_IAM_SIGN_IN; with the switch OFF
// nothing here is created.
//
// The refresh token lives ONLY in this closure (memory): not in localStorage or sessionStorage, as the IAM note
// requires, and it is never logged. A reload starts anonymous, exactly like the access token (ADR-004 D4).
// Rotation: every successful renewal returns a NEW refresh token and the old one is spent at once, so the
// renewer keeps exactly one, and runs ONE renewal at a time (callers share the promise in flight). Reusing a
// spent token makes IAM revoke the whole chain.
//
// Request (no secret, no Authorization, no scope, no code_verifier):
//   POST <issuer>/oauth2/token  grant_type=refresh_token&client_id=<id>&refresh_token=<current>
// `invalid_grant` ends the session. A network failure that may have reached IAM also ends it (the token may be
// spent); 429/503 keep the token and try again later. Renewal starts about a minute before the token expires.
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { nonEmpty } from './sign-in.js';

export const REFRESH_GRANT = 'refresh_token';
export const RENEW_BEFORE_EXPIRY_MS = 60_000;
export const MIN_RENEW_DELAY_MS = 5_000;
export const TRANSIENT_RETRY_MS = 30_000;

/** Expiry (ms since epoch) from the JWT `exp` claim, else from `expiresIn` seconds; null when neither is usable. */
export function accessTokenExpiry(accessToken, { expiresIn, now = Date.now() } = {}) {
  try {
    const payload = JSON.parse(atob(accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (Number.isFinite(payload.exp)) return payload.exp * 1000;
  } catch {
    // not a readable JWT: fall back to expires_in
  }
  return Number.isFinite(expiresIn) && expiresIn > 0 ? now + expiresIn * 1000 : null;
}

/**
 * @param {{ tokenUrl: string, clientId: string }} config `<issuer>/oauth2/token` and `market-web`
 * @param {{ fetchImpl?: typeof fetch, now?: () => number, setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout }} [options]
 */
export function createIamWebRenewal({ tokenUrl, clientId }, { fetchImpl = (...args) => globalThis.fetch(...args), now = () => Date.now(), setTimer = (...a) => setTimeout(...a), clearTimer = (...a) => clearTimeout(...a) } = {}) {
  let refreshToken = null;
  let timer = null;
  let inFlight = null;
  let generation = 0; // bumped on stop(), so an answer for an ended session is dropped

  const clearTimerNow = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };
  const schedule = (delay) => {
    clearTimerNow();
    timer = setTimer(() => {
      timer = null;
      renew();
    }, delay);
  };
  const scheduleFor = (expiry) => {
    if (expiry === null) return;
    schedule(Math.max(expiry - now() - RENEW_BEFORE_EXPIRY_MS, MIN_RENEW_DELAY_MS));
  };
  const end = () => {
    // Only a session that is still live is expired; the refresh token is dropped either way.
    refreshToken = null;
    clearTimerNow();
    const { accessToken } = useSessionStore.getState();
    useSessionStore.getState().expireSession(accessToken);
  };

  async function run() {
    const mine = generation;
    const spent = refreshToken;
    if (!nonEmpty(spent)) return null;
    let response;
    try {
      response = await fetchImpl(tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({ grant_type: REFRESH_GRANT, client_id: clientId, refresh_token: spent }).toString(),
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
    } catch {
      // The request may have reached IAM and spent the token: never retry with it; sign in again.
      if (mine === generation) end();
      return null;
    }
    if (mine !== generation) return null;
    const payload = await response.json().catch(() => null);
    if (response.ok) {
      const bearer = typeof payload?.token_type === 'string' && payload.token_type.toLowerCase() === 'bearer';
      if (!bearer || !nonEmpty(payload?.access_token) || !nonEmpty(payload?.refresh_token)) {
        end(); // an answer we cannot use: the old token is spent, and the new one is unknown
        return null;
      }
      refreshToken = payload.refresh_token; // the rotated token, from EVERY response
      useSessionStore.getState().renew(payload.access_token);
      scheduleFor(accessTokenExpiry(payload.access_token, { expiresIn: payload.expires_in, now: now() }));
      return payload.access_token;
    }
    if (response.status === 429 || response.status === 503) {
      // Not a sign-out, and the token was not spent: try again later.
      schedule(TRANSIENT_RETRY_MS);
      return null;
    }
    if (payload?.error === 'invalid_grant') end();
    return null;
  }

  function renew() {
    inFlight ??= run().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  // The session ends (sign-out, expiry): forget the token, and revoke it at IAM on an explicit sign-out.
  const unsubscribe = useSessionStore.subscribe((state, previous) => {
    if (previous.status === SessionStatus.SIGNED_IN && state.status !== SessionStatus.SIGNED_IN && refreshToken) {
      const revoked = refreshToken;
      stop();
      if (state.status === SessionStatus.ANONYMOUS) revoke(revoked);
    }
  });

  function revoke(token) {
    const url = tokenUrl.replace(/\/token$/, '/revoke');
    Promise.resolve()
      .then(() =>
        fetchImpl(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token, token_type_hint: 'refresh_token', client_id: clientId }).toString(),
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
        }),
      )
      .catch(() => undefined); // best effort: the token also expires on its own
  }

  function stop() {
    generation += 1;
    refreshToken = null;
    clearTimerNow();
  }

  return {
    /** After a successful IAM sign-in: keep the refresh token in memory and schedule the first renewal. */
    start({ accessToken, refreshToken: token, expiresIn }) {
      if (!nonEmpty(token)) return; // the client got no refresh token: the session ends with the access token
      refreshToken = token;
      scheduleFor(accessTokenExpiry(accessToken, { expiresIn, now: now() }));
    },
    /** One renewal at a time; resolves with the new access token, or null when none was obtained. */
    renew,
    /**
     * For the API client's 401 path: renews once, unless a renewal already replaced the rejected token.
     * @param {{ accessToken: string }} rejected
     */
    async renewAfterUnauthorized({ accessToken }) {
      if (!nonEmpty(refreshToken) && !inFlight) return null;
      const current = useSessionStore.getState().accessToken;
      if (inFlight) return renew();
      if (current && current !== accessToken) return current; // renewed meanwhile
      return renew();
    },
    stop,
    dispose() {
      stop();
      unsubscribe();
    },
  };
}
