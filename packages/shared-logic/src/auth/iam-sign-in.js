// Sign-in through IAM (cutover decisions Q3a, Q3b; behind a build-time switch, default OFF). Platform-neutral.
//
// Mini App (Q3a): the Zalo access token, and the optional phone token, are exchanged at the ABSOLUTE IAM token
// URL (`POST <issuer>/oauth2/token`, RFC 8693 token exchange, public client, no secret, no storefront key) for
// an IAM access token (15 minutes, no refresh token, no ID token). That token is the bearer for store-api, whose
// `aud` includes `store-api` (Q11); then `POST /me/customer`. Renewal is the same exchange again, which needs no
// phone. Web (Q3b): the OIDC redirect hands over the IAM ACCESS token, used as the bearer instead of calling
// `/auth/login` with the ID token. Spec: IAM note 2026-12-05 (mini-app-token-exchange); IAM ADR-006.
//
// As on the store path: the access token lives only in the in-memory session store. The Zalo token, phone token
// and IAM token are never kept, put in a URL, or logged.
import { ApiRequestError } from '@mnd-market/api-client';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { SignInProblem, loadCustomer, nonEmpty } from './sign-in.js';

export const TOKEN_EXCHANGE_GRANT = 'urn:ietf:params:oauth:grant-type:token-exchange';
export const ZALO_SUBJECT_TOKEN_TYPE = 'urn:mnd:iam:token-type:zalo-mini-app-access-token';

/** One exchange → `{ token, accountLinkAvailable }` or `{ problem }`. IAM's OAuth2 errors map onto the existing problems. */
async function exchange(fetchImpl, { tokenUrl, clientId }, { zaloToken, phoneToken }) {
  const body = new URLSearchParams({ grant_type: TOKEN_EXCHANGE_GRANT, subject_token: zaloToken, subject_token_type: ZALO_SUBJECT_TOKEN_TYPE, client_id: clientId });
  if (nonEmpty(phoneToken)) body.set('phone_token', phoneToken);
  let response;
  try {
    response = await fetchImpl(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString(),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
  } catch (cause) {
    return { problem: { ok: false, problem: SignInProblem.FAILED, error: new ApiRequestError({ status: 0, cause }) } };
  }
  const payload = await response.json().catch(() => null);
  if (response.ok) {
    const bearer = typeof payload?.token_type === 'string' && payload.token_type.toLowerCase() === 'bearer';
    if (!bearer || !nonEmpty(payload?.access_token)) return { problem: { ok: false, problem: SignInProblem.FAILED } };
    return { token: payload.access_token, accountLinkAvailable: payload.accountLinkAvailable === true };
  }
  const { status } = response;
  const code = typeof payload?.error === 'string' ? payload.error : '';
  const description = typeof payload?.error_description === 'string' ? payload.error_description : '';
  // `phone_token: not accepted`: Zalo refused it, or it is not a Vietnamese mobile (the buyer may go on without).
  if (status === 400 && code === 'invalid_request' && /phone_token/i.test(description)) return { problem: { ok: false, problem: SignInProblem.PHONE_INVALID } };
  // `invalid_grant` covers a refused Zalo token and a person IAM refuses (deactivated, TOTP enabled, unknown
  // without self-registration): one generic refusal, as IAM intends.
  if (status === 400 && code === 'invalid_grant') return { problem: { ok: false, problem: SignInProblem.ACCOUNT_REFUSED } };
  if (status === 503) return { problem: { ok: false, problem: SignInProblem.ZALO_UNAVAILABLE, error: new ApiRequestError({ status }) } };
  // Wrong client, rate limit (429), or anything else: a plain failure; `error.kind` tells the screen which.
  return { problem: { ok: false, problem: SignInProblem.FAILED, error: new ApiRequestError({ status }) } };
}

/** Starts, or renews, the in-memory session with an IAM access token, then loads the customer. */
async function startSession(apiClient, accessToken) {
  const session = useSessionStore.getState();
  // Renewing a live session: the same buyer and customer, so only the token changes (ADR-012 D4).
  if (session.status === SessionStatus.SIGNED_IN && session.customerId) {
    session.renew(accessToken);
    return { ok: true };
  }
  session.signIn(accessToken);
  return loadCustomer(apiClient);
}

/**
 * Mini App sign-in through IAM. Same contract as signInWithZalo(): `{ ok: true, accountLinkAvailable } | { ok: false, problem }`.
 * @param {object} apiClient from createStorefrontApiClient()
 * @param {{ getAccessToken: () => Promise<string>, getPhoneToken: () => Promise<string|null> }} zalo
 * @param {{ tokenUrl: string|null, clientId: string }} iam from resolveIamSignInConfig()
 * @param {{ phone?: 'ask' | 'skip', renew?: boolean, fetchImpl?: typeof fetch }} [options]
 */
export async function signInWithZaloIam(apiClient, zalo, iam, { phone = 'ask', renew = false, fetchImpl = (...args) => globalThis.fetch(...args) } = {}) {
  if (!nonEmpty(iam?.tokenUrl)) return { ok: false, problem: SignInProblem.UNAVAILABLE };
  let zaloToken;
  try {
    zaloToken = await zalo.getAccessToken();
  } catch (error) {
    return { ok: false, problem: SignInProblem.FAILED, error };
  }
  // Outside Zalo, zmp-sdk answers with an empty token: there is no one to sign in.
  if (!nonEmpty(zaloToken)) return { ok: false, problem: SignInProblem.UNAVAILABLE };
  let phoneToken = null;
  if (phone === 'ask' && !renew) {
    try {
      phoneToken = await zalo.getPhoneToken();
    } catch {
      phoneToken = null; // declined: go on without the phone
    }
  }
  const answer = await exchange(fetchImpl, iam, { zaloToken, phoneToken });
  if (answer.problem) return answer.problem;
  const started = await startSession(apiClient, answer.token);
  return started.ok ? { ok: true, accountLinkAvailable: answer.accountLinkAvailable } : started;
}

/**
 * Web sign-in through IAM: the OIDC redirect's IAM ACCESS token becomes the store-api bearer (no `/auth/login`).
 * @returns {Promise<{ ok: true } | { ok: false, problem: string, error?: unknown }>}
 */
export async function completeIamSignIn(apiClient, { accessToken } = {}) {
  if (!nonEmpty(accessToken)) return { ok: false, problem: SignInProblem.FAILED };
  useSessionStore.getState().signIn(accessToken);
  return loadCustomer(apiClient);
}
