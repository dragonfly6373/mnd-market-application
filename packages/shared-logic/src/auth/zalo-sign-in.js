// Zalo Mini App sign-in (ADR-012; ADR-003 D4 in part; Storefront SAD §4 J8, §12). Platform-neutral: the Mini
// App passes its zmp-sdk binding (`getAccessToken`, `getPhoneToken`), so this module imports no Zalo code.
//
// Built (backend E02-T25, IAM SAD §16, backend ADR-049 D2, D3, ADR-068, our R20; flag `IAM_ZALO_MINI_APP_ENABLED`):
// `POST /auth/zalo-mini-app` `{accessToken, phoneToken?, deviceToken?}` → `LoginResponse` plus
// `accountLinkAvailable`. Every `AUTHENTICATED` answer carries `sessionToken` and `sessionExpiresAt` (15 minutes),
// also with `phoneVerificationRequired` or `accountLinkAvailable` (ADR-068 D1); an answer without a token is
// malformed and a failure. A valid `phoneToken` trusts the device, and a presented unverified `deviceToken` is
// upgraded in place, so no new token comes back (D2). Renewal is the same call again (D5). Then `POST /me/customer`
// (built, E06-T13) through loadCustomer().
//
// Kept on the device (ADR-012 D3): only the backend's `deviceToken`, under ZALO_DEVICE_KEY, through the storage
// backend the app set (Zalo native storage). The Zalo access token and phone token are sent once in the body
// and never kept; the session token lives in the in-memory session store. None is logged or put in a URL.
import { useEffect, useRef, useState } from 'react';
import { useApiClient } from '../api/storefront-api.js';
import { safeJsonStorage } from '../storage.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { signInWithZaloIam } from './iam-sign-in.js';
import { LoginState, SignInProblem, loadCustomer, nonEmpty, refused } from './sign-in.js';

export const ZALO_DEVICE_KEY = 'mnd-market.zalo-device';
const ROUTE = '/auth/zalo-mini-app';

const readDeviceToken = async () => {
  const kept = await safeJsonStorage.getItem(ZALO_DEVICE_KEY);
  return nonEmpty(kept?.deviceToken) ? kept.deviceToken : null;
};
const keepDeviceToken = (deviceToken) => safeJsonStorage.setItem(ZALO_DEVICE_KEY, { deviceToken });

/** Deletes the kept device token: on sign-out, and when the backend no longer trusts it (ADR-012 D3). */
export const forgetZaloDevice = () => safeJsonStorage.removeItem(ZALO_DEVICE_KEY);

/** One exchange → `{ data }`, or `{ problem }` for a refusal the buyer is told about. */
async function exchange(apiClient, body) {
  try {
    const { data } = await apiClient.post(ROUTE, body);
    return { data };
  } catch (error) {
    // The built route sends `400 VALIDATION_ERROR` with the additive `reason: invalidPhoneToken` (backend ADR-070, our
    // R23); `hasReason` reads it. Any other `400` is a plain failure.
    if (error?.hasReason?.('invalidPhoneToken')) return { problem: { ok: false, problem: SignInProblem.PHONE_INVALID } };
    if (error?.status === 503) return { problem: { ok: false, problem: SignInProblem.ZALO_UNAVAILABLE, error } };
    if (refused(error)) return { problem: { ok: false, problem: SignInProblem.ACCOUNT_REFUSED } };
    return { problem: { ok: false, problem: SignInProblem.FAILED, error } };
  }
}

/** An `AUTHENTICATED` answer → the session, the new device token if any, then the customer (ADR-012 D5). */
async function finish(apiClient, data) {
  switch (data?.state) {
    case LoginState.AUTHENTICATED: {
      if (!nonEmpty(data.sessionToken)) return { ok: false, problem: SignInProblem.FAILED };
      if (nonEmpty(data.deviceToken)) await keepDeviceToken(data.deviceToken);
      const session = useSessionStore.getState();
      // Renewing a live session: the same buyer and customer, so only the token changes (ADR-012 D4).
      if (session.status === SessionStatus.SIGNED_IN && session.customerId) {
        session.renew(data.sessionToken);
        return { ok: true, accountLinkAvailable: data.accountLinkAvailable === true };
      }
      session.signIn(data.sessionToken);
      const customer = await loadCustomer(apiClient);
      return customer.ok ? { ok: true, accountLinkAvailable: data.accountLinkAvailable === true } : customer;
    }
    case LoginState.DEVICE:
      return { ok: false, problem: SignInProblem.VERIFICATION_REQUIRED };
    case LoginState.MFA:
      return { ok: false, problem: SignInProblem.MFA_REQUIRED };
    default:
      return { ok: false, problem: SignInProblem.FAILED };
  }
}

/**
 * Signs the buyer in with Zalo (ADR-012 D2–D5). With a kept device token it sends that and asks nothing. Without
 * one, or when the backend no longer trusts it (`DEVICE_VERIFICATION_PENDING`, the token is then forgotten), it
 * asks for the phone through `getPhoneToken()` (a declined or failed prompt means no phone), unless `phone` is
 * `'skip'`. A renewal (`renew: true`) never asks: it ends with `renewal-needs-phone` instead.
 * @param {object} apiClient from createStorefrontApiClient()
 * @param {{ getAccessToken: () => Promise<string>, getPhoneToken: () => Promise<string|null> }} zalo
 * @param {{ phone?: 'ask' | 'skip', renew?: boolean }} [options]
 * @returns {Promise<{ ok: true, accountLinkAvailable: boolean } | { ok: false, problem: string, error?: unknown }>}
 */
export async function signInWithZalo(apiClient, zalo, { phone = 'ask', renew = false, fetchImpl } = {}) {
  // The IAM switch (cutover Q3a), carried by the platform binding as `zalo.iam`; OFF leaves the store-api path below.
  if (zalo?.iam?.enabled) return signInWithZaloIam(apiClient, zalo, zalo.iam, { phone, renew, ...(fetchImpl ? { fetchImpl } : {}) });
  let accessToken;
  try {
    accessToken = await zalo.getAccessToken();
  } catch (error) {
    return { ok: false, problem: SignInProblem.FAILED, error };
  }
  // Outside Zalo, zmp-sdk answers with an empty token: there is no one to sign in.
  if (!nonEmpty(accessToken)) return { ok: false, problem: SignInProblem.UNAVAILABLE };

  const deviceToken = await readDeviceToken();
  if (deviceToken) {
    const answer = await exchange(apiClient, { accessToken, deviceToken });
    if (answer.problem) return answer.problem;
    if (answer.data?.state !== LoginState.DEVICE) return finish(apiClient, answer.data);
    await forgetZaloDevice();
  }
  if (renew) return { ok: false, problem: SignInProblem.RENEWAL_NEEDS_PHONE };

  let phoneToken = null;
  if (phone === 'ask') {
    try {
      phoneToken = await zalo.getPhoneToken();
    } catch {
      phoneToken = null;
    }
  }
  const answer = await exchange(apiClient, nonEmpty(phoneToken) ? { accessToken, phoneToken } : { accessToken });
  return answer.problem ?? finish(apiClient, answer.data);
}

/** Problems after which the session cannot go on: it is ended, and the buyer signs in again (ADR-012 D4). */
const ENDS_SESSION = new Set([SignInProblem.RENEWAL_NEEDS_PHONE, SignInProblem.ACCOUNT_REFUSED, SignInProblem.VERIFICATION_REQUIRED, SignInProblem.MFA_REQUIRED]);

/**
 * Renews the Mini App session without any prompt (ADR-012 D4), from a live or an expired session. A renewal
 * that would need the phone, or that the backend refuses, ends the session (`expired`); a network or Zalo
 * failure leaves it to expire on its own, so the next attempt can still succeed.
 */
export async function renewZaloSession(apiClient, zalo) {
  const before = useSessionStore.getState().accessToken;
  const result = await signInWithZalo(apiClient, zalo, { renew: true });
  if (!result.ok && ENDS_SESSION.has(result.problem)) {
    const session = useSessionStore.getState();
    if (session.status === SessionStatus.SIGNED_IN && session.accessToken === before) session.expireSession(before);
  }
  return result;
}

/** IAM sessions last 15 minutes (`IAM_SESSION_TTL`); the Mini App renews two minutes before. */
export const ZALO_RENEW_AFTER_MS = 13 * 60 * 1000;

/**
 * Keeps a Mini App session alive (ADR-012 D4): renews it `renewAfterMs` after each sign-in or renewal, and once
 * when it expires (a `401`). Call once, in the Mini App shell.
 * @returns {{ renewing: boolean }} true while a renewal runs, so an "expired" notice can wait for its outcome
 */
export function useZaloSessionRenewal(zalo, { renewAfterMs = ZALO_RENEW_AFTER_MS } = {}) {
  const apiClient = useApiClient();
  const status = useSessionStore((state) => state.status);
  const accessToken = useSessionStore((state) => state.accessToken);
  const running = useRef(false);
  const triedExpiry = useRef(false);
  const [renewing, setRenewing] = useState(false);

  useEffect(() => {
    const renew = () => {
      if (running.current) return;
      running.current = true;
      setRenewing(true);
      renewZaloSession(apiClient, zalo).finally(() => {
        running.current = false;
        setRenewing(false);
      });
    };
    if (status === SessionStatus.SIGNED_IN) {
      triedExpiry.current = false;
      const timer = setTimeout(renew, renewAfterMs);
      return () => clearTimeout(timer);
    }
    if (status === SessionStatus.EXPIRED && !triedExpiry.current) {
      triedExpiry.current = true;
      renew();
    }
    return undefined;
  }, [apiClient, zalo, status, accessToken, renewAfterMs]);

  return { renewing };
}
