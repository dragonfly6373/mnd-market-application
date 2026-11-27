// Completing a sign-in with the backend (ADR-004 D3, D6; Storefront SAD §4 J8). Platform-neutral: each app
// obtains the provider token its own way (web: the OIDC redirect in apps/buyer-web/src/platform/; Mini App:
// the Zalo exchange in E02-T09) and hands it here.
//
// Backend (built): `POST /auth/login` `{ idToken }` → `{ state, sessionToken, … }` (IAM SAD §9, §16;
// backend E02-T24), then `POST /me/customer` → the buyer's customer `{ id, … }` (backend ADR-049 D5,
// E06-T13). Only `AUTHENTICATED` starts a session. No token, challenge, or device token is kept beyond the
// in-memory session store, and none is logged (ADR-004 D4).
import { ErrorKind } from '@mnd-market/api-client';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';

/** Why a sign-in did not complete. The app explains each one; none carries personal data. */
export const SignInProblem = Object.freeze({
  /** No issuer configured for this environment (ADR-004 D2). */
  UNAVAILABLE: 'unavailable',
  /** `DEVICE_VERIFICATION_PENDING`: an OTP to the account's phone, which the storefront does not offer yet. */
  VERIFICATION_REQUIRED: 'verification-required',
  /** `MFA_PENDING`: an authenticator code, which the storefront does not offer yet. */
  MFA_REQUIRED: 'mfa-required',
  /** The backend refused the account (`401`/`403`), for example a deleted identity. */
  ACCOUNT_REFUSED: 'account-refused',
  /** Signed in, but `POST /me/customer` failed; the session is kept and the call can be retried. */
  CUSTOMER_FAILED: 'customer-failed',
  /** Anything else: the provider callback, the network, or the server. `error` says which, by kind. */
  FAILED: 'failed',
  /** Zalo (ADR-012): the backend could not reach Zalo (`503`); try again later. */
  ZALO_UNAVAILABLE: 'zalo-unavailable',
  /** Zalo (ADR-012): the phone token was refused (`400 invalidPhoneToken`); ask again or continue without it. */
  PHONE_INVALID: 'phone-invalid',
  /** Zalo (ADR-012 D4): a silent renewal would need the phone, so the session ends instead. */
  RENEWAL_NEEDS_PHONE: 'renewal-needs-phone',
});

export const LoginState = Object.freeze({ AUTHENTICATED: 'AUTHENTICATED', DEVICE: 'DEVICE_VERIFICATION_PENDING', MFA: 'MFA_PENDING' });
export const nonEmpty = (value) => typeof value === 'string' && value.trim() !== '';
export const refused = (error) => error?.kind === ErrorKind.UNAUTHORIZED || error?.kind === ErrorKind.FORBIDDEN;

/**
 * `POST /me/customer` for the current session, keeping the customer ID in memory.
 * @returns {Promise<{ ok: true } | { ok: false, problem: string, error?: unknown }>}
 */
export async function loadCustomer(apiClient) {
  try {
    const { data } = await apiClient.post('/me/customer', {});
    if (!nonEmpty(data?.id)) return { ok: false, problem: SignInProblem.CUSTOMER_FAILED };
    useSessionStore.getState().setCustomerId(data.id);
    return { ok: true };
  } catch (error) {
    // A 401 here has already expired the session (createStorefrontApiClient onUnauthorized).
    if (useSessionStore.getState().status !== SessionStatus.SIGNED_IN) return { ok: false, problem: SignInProblem.ACCOUNT_REFUSED };
    return { ok: false, problem: SignInProblem.CUSTOMER_FAILED, error };
  }
}

/**
 * Exchanges the provider's ID token for a session, then loads the buyer's customer.
 * The bearer is the backend's `sessionToken` when it returns one, otherwise the ID token itself (a buyer
 * without a verified phone, IAM SAD §9). The device token is neither sent nor kept (ADR-004 D4).
 * @param {object} apiClient from createStorefrontApiClient()
 * @param {{ idToken: string }} credentials
 * @returns {Promise<{ ok: true } | { ok: false, problem: string, error?: unknown }>}
 */
export async function completeSignIn(apiClient, { idToken } = {}) {
  if (!nonEmpty(idToken)) return { ok: false, problem: SignInProblem.FAILED };
  let data;
  try {
    ({ data } = await apiClient.post('/auth/login', { idToken }));
  } catch (error) {
    return refused(error) ? { ok: false, problem: SignInProblem.ACCOUNT_REFUSED } : { ok: false, problem: SignInProblem.FAILED, error };
  }
  switch (data?.state) {
    case LoginState.AUTHENTICATED:
      useSessionStore.getState().signIn(nonEmpty(data.sessionToken) ? data.sessionToken : idToken);
      return loadCustomer(apiClient);
    case LoginState.DEVICE:
      return { ok: false, problem: SignInProblem.VERIFICATION_REQUIRED };
    case LoginState.MFA:
      return { ok: false, problem: SignInProblem.MFA_REQUIRED };
    default:
      return { ok: false, problem: SignInProblem.FAILED };
  }
}

const RESERVED = /^\/(auth|sign-in)(\/|$|\?)/;

/**
 * A path to return to after sign-in: same-origin, absolute, and not a sign-in route; otherwise `/`.
 * It travels through the provider's redirect, so anything else (`//host`, `https:`, `/\`) is refused.
 */
export function safeReturnPath(value) {
  if (typeof value !== 'string' || value.length > 512 || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  if (/\s/.test(value) || [...value].some((c) => c.charCodeAt(0) < 0x20) || RESERVED.test(value)) return '/';
  return value;
}

/** The sign-in page with the path to come back to (ADR-004 D6): the header now, checkout in E02-T06. */
export function signInPath(returnTo) {
  const path = safeReturnPath(returnTo);
  return path === '/' ? '/sign-in' : `/sign-in?returnTo=${encodeURIComponent(path)}`;
}
