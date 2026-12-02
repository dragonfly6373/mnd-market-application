// Identity link (ADR-014; ADR-012 D5 in part; Storefront SAD §4 J8). Platform-neutral: the Mini App passes its
// zmp-sdk binding (`getAccessToken`, `getPhoneToken`).
//
// Built (backend E02-T26, IAM SAD §16, backend ADR-049 D4; flag on, not deployed to mnd-dev):
// 1. `POST /auth/identity-link` `{accessToken, phoneToken}`, bearer = the Zalo-only session → `{challengeId,
//    maskedPhone, expiresAt}`; the six-digit code goes to the EXISTING account's phone (5 minutes, 3 attempts, 60 s
//    between requests).
// 2. `POST /auth/identity-link/completion` `{challengeId, code}` → `{authIdentityId, signInAgain: true}`; the Zalo
//    session and its devices are dead, so the client signs in again through signInWithZalo() (ADR-014 D7).
// Refusals: `404` flag off; `401` the session or the access token; `400` `invalidPhoneToken` (by `reason`) or a wrong
// code; `409` several cases, told apart only by the English message today (R24 asks for `reason`); `410` expired;
// `429` too many codes; `503` OTP delivery or Zalo down.
//
// Nothing here is kept or logged: the Zalo tokens and the code are sent once. Any failure leaves the Zalo-only
// session untouched (ADR-014 D8); only a completed link ends it.
import { useSessionStore } from '../stores/session-store.js';
import { nonEmpty } from './sign-in.js';
import { forgetZaloDevice, signInWithZalo } from './zalo-sign-in.js';

/** Why a step of the link did not complete. The UI words each one. */
export const IdentityLinkProblem = Object.freeze({
  /** Not inside Zalo: no access token to send. */
  UNAVAILABLE: 'unavailable',
  /** The buyer declined the phone consent, or Zalo gave no phone token. */
  PHONE_DECLINED: 'phone-declined',
  /** `400 invalidPhoneToken`: the consent expired or is not valid. */
  PHONE_INVALID: 'phone-invalid',
  /** `401`: the session or the Zalo access token was refused; the session renews on its own (ADR-012 D4). */
  SESSION_ENDED: 'session-ended',
  /** `404`: the backend's link flag is off. */
  DISABLED: 'disabled',
  HOLDS_ROLE: 'holds-role',
  NOT_ZALO_ONLY: 'not-zalo-only',
  NO_HOLDER: 'no-holder',
  TARGET_LINKED: 'target-linked',
  PHONE_CHANGED: 'phone-changed',
  TARGET_UNAVAILABLE: 'target-unavailable',
  CODE_USED: 'code-used',
  /** A `409` this client cannot name. */
  CONFLICT: 'conflict',
  /** `429`. */
  TOO_MANY: 'too-many',
  /** `503`: the code could not be sent, or Zalo did not answer. */
  SERVICE_UNAVAILABLE: 'service-unavailable',
  /** `400` on completion: a wrong code (the backend also answers so after 3 wrong ones). */
  CODE_WRONG: 'code-wrong',
  /** `410`. */
  CODE_EXPIRED: 'code-expired',
  FAILED: 'failed',
});
const P = IdentityLinkProblem;

// R24 (pending): the `reason` names we ask for, and PROVISIONAL the exact English messages the built backend sends
// today. A message not listed here is a plain `conflict`, so a reworded backend cannot break the flow.
const REASONS = new Map([
  ['holdsRole', P.HOLDS_ROLE],
  ['notAZaloOnlyIdentity', P.NOT_ZALO_ONLY],
  ['noPhoneHolder', P.NO_HOLDER],
  ['targetHasZalo', P.TARGET_LINKED],
  ['phoneHolderChanged', P.PHONE_CHANGED],
  ['targetUnavailable', P.TARGET_UNAVAILABLE],
  ['codeAlreadyUsed', P.CODE_USED],
]);
const PROVISIONAL_MESSAGES = new Map([
  ['An identity with a role cannot be linked', P.HOLDS_ROLE],
  ['Only a Zalo sign-in can be linked', P.NOT_ZALO_ONLY],
  ['No account holds this phone', P.NO_HOLDER],
  ['The account is already linked to a Zalo identity', P.TARGET_LINKED],
  ['The account phone has changed', P.PHONE_CHANGED],
  ['The account is no longer available', P.TARGET_UNAVAILABLE],
  ['This code has already been used', P.CODE_USED],
]);

function conflictProblem(error) {
  for (const entry of error.errors ?? []) {
    if (REASONS.has(entry.reason)) return REASONS.get(entry.reason);
  }
  for (const entry of error.errors ?? []) {
    if (PROVISIONAL_MESSAGES.has(entry.message)) return PROVISIONAL_MESSAGES.get(entry.message);
  }
  return P.CONFLICT;
}

/** An API failure → `{ ok: false, problem }`. `step` is `'request'` or `'completion'`. */
function refusal(error, step) {
  const failed = (problem) => ({ ok: false, problem, ...(problem === P.FAILED ? { error } : {}) });
  switch (error?.status) {
    case 400:
      if (error.hasReason?.('invalidPhoneToken')) return failed(P.PHONE_INVALID);
      return failed(step === 'completion' ? P.CODE_WRONG : P.FAILED);
    case 401:
      return failed(P.SESSION_ENDED);
    case 404:
      return failed(P.DISABLED);
    case 409:
      return failed(conflictProblem(error));
    case 410:
      return failed(P.CODE_EXPIRED);
    case 429:
      return failed(P.TOO_MANY);
    case 503:
      return failed(P.SERVICE_UNAVAILABLE);
    default:
      return failed(P.FAILED);
  }
}

/**
 * Asks the backend to send the code: a fresh access token and phone token (ADR-014 D4), then the request. The Zalo-only
 * session stays signed in whatever the answer.
 * @param {object} apiClient from createStorefrontApiClient()
 * @param {{ getAccessToken: () => Promise<string>, getPhoneToken: () => Promise<string|null> }} zalo
 * @returns {Promise<{ ok: true, challengeId: string, maskedPhone: string, expiresAt: number } | { ok: false, problem: string, error?: unknown }>}
 *   `expiresAt` in epoch milliseconds
 */
export async function requestIdentityLink(apiClient, zalo) {
  let accessToken;
  try {
    accessToken = await zalo.getAccessToken();
  } catch (error) {
    return { ok: false, problem: P.FAILED, error };
  }
  if (!nonEmpty(accessToken)) return { ok: false, problem: P.UNAVAILABLE };
  let phoneToken;
  try {
    phoneToken = await zalo.getPhoneToken();
  } catch {
    phoneToken = null;
  }
  if (!nonEmpty(phoneToken)) return { ok: false, problem: P.PHONE_DECLINED };
  try {
    const { data } = await apiClient.post('/auth/identity-link', { accessToken, phoneToken });
    const expiresAt = Date.parse(data?.expiresAt);
    if (!nonEmpty(data?.challengeId) || !nonEmpty(data?.maskedPhone) || Number.isNaN(expiresAt)) return { ok: false, problem: P.FAILED };
    return { ok: true, challengeId: data.challengeId, maskedPhone: data.maskedPhone, expiresAt };
  } catch (error) {
    return refusal(error, 'request');
  }
}

/**
 * Signs in again after a link (ADR-014 D7): the old session and the kept device token are dead, so the kept token is
 * forgotten and the normal Mini App sign-in asks for the phone once more (the account now has a verified phone, so a
 * device without a trusted token needs the proof).
 * @returns {Promise<{ ok: true } | { ok: false, problem: string, error?: unknown }>} problems are SignInProblem values
 */
export async function signInAfterLink(apiClient, zalo) {
  useSessionStore.getState().signOut();
  await forgetZaloDevice();
  const result = await signInWithZalo(apiClient, zalo);
  // The account now holds the phone, so a link offer here would be a loop: it is never shown again.
  return result.ok ? { ok: true } : result;
}

/**
 * Completes the link with the code, and signs in again when the backend says so.
 * @returns {Promise<{ ok: true, signedIn: boolean, signInProblem?: string } | { ok: false, problem: string, error?: unknown }>}
 *   `ok: true, signedIn: false` means the accounts ARE linked but the new sign-in failed: offer signInAfterLink()
 */
export async function completeIdentityLink(apiClient, zalo, { challengeId, code }) {
  try {
    await apiClient.post('/auth/identity-link/completion', { challengeId, code });
  } catch (error) {
    return refusal(error, 'completion');
  }
  // The contract always sends `signInAgain: true`; the identity moved either way, so the client signs in again.
  const signedIn = await signInAfterLink(apiClient, zalo);
  return signedIn.ok ? { ok: true, signedIn: true } : { ok: true, signedIn: false, signInProblem: signedIn.problem };
}

