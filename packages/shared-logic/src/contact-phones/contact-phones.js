// Buyer contact phones (ADR-034 D3; user decision 2026-12-04 (S7); store E06-T09, `CustomerContactPhoneController`). The buyer keeps
// emergency and notification contact numbers on the account. Built owner routes (IAM session; another buyer's customer or contact is
// `404`, an API key `403`):
//   `GET /customers/{customerId}/contact-phones` → `[{ id, customerId, contactType, name, relationship, phone, primary, unverified,
//     phoneVerificationId, phoneVerifiedAt }]`; `POST` (`201`) and `PUT …/{id}` take `{ contactType: EMERGENCY|NOTIFICATION, name (max 200),
//     relationship? (max 100), phone (8-15 digits, optional +), primary? }`; `PUT …/{id}/primary`; `DELETE …/{id}` (`204`);
//     `POST …/{id}/phone-verification` links a number the buyer verified through IAM (`409` when not verified).
//   Rules the STORE decides (C2, C3, C4): at most 2 numbers per type (`409` on the third create), one primary per type (the first is primary;
//   a new primary demotes the old; deleting the primary promotes the oldest left), an unverified number is saved and flagged `unverified`
//   (a changed number clears its verification), the type cannot change on update (`400`), no step-up. The refusals carry no `reason`
//   (they are logged only), so a refusal is read by its status and the action.
// Verifying (IAM SAD §9.1): `POST /auth/phone-verification` `{ phoneNumber, kind: 'CONTACT' }` → `{ challengeId, phoneNumber, kind, expiresAt }`
//   (six-digit code by Zalo, 5 minutes, 3 wrong attempts, 60 s between sends, 2 sends in 5 minutes → `429`; Vietnamese mobiles only → `400`);
//   `POST /auth/phone-verification/completion` `{ challengeId, code }` → `{ verificationId, phoneNumber, kind, verifiedAt }` (wrong code `400`
//   `invalidCode`, replay `409`, expired `410`, backend ADR-071 D3 on the shared verification, an ASSUMPTION for this route until the host run);
//   then the link route above.
// Personal data: a phone number, a name and a relationship are kept in the query cache only (dropped on sign-out with the session), never in
// storage or logs; the code is sent once.
import { ApiRequestError, ErrorKind } from '@mnd-market/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useApiClient } from '../api/storefront-api.js';
import { loadCustomer } from '../auth/sign-in.js';
import { createQueryKeys } from '../query/query-keys.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { walletKeys } from '../wallet/wallet.js';

export const ContactType = Object.freeze({ EMERGENCY: 'EMERGENCY', NOTIFICATION: 'NOTIFICATION' });
export const CONTACT_TYPE_LABELS = Object.freeze({ EMERGENCY: 'Liên hệ khẩn cấp', NOTIFICATION: 'Nhận thông báo quan trọng' });
export const contactTypeLabel = (type) => (Object.hasOwn(CONTACT_TYPE_LABELS, type ?? '') ? CONTACT_TYPE_LABELS[type] : 'Liên hệ');
/** Store `CustomerContactPhoneService.MAX_PER_TYPE`. The store enforces it; the client only hides the add button at the limit. */
export const MAX_CONTACT_PHONES_PER_TYPE = 2;
export const CONTACT_NAME_MAX = 200;
export const CONTACT_RELATIONSHIP_MAX = 100;
export const contactPhoneKeys = createQueryKeys('contact-phones');

/**
 * A Vietnamese mobile as typed (`0912 345 678`, `84912345678`, `+84 912.345.678`, `0084…`) → `+84912345678`, or null. The same rule as the
 * IAM verification (`PhoneNumbers`): the subscriber part starts with 3, 5, 7, 8 or 9 and has nine digits.
 */
export function normalizeVnMobile(input) {
  if (typeof input !== 'string') return null;
  const compact = input.trim().replace(/[\s.\-()]/g, '');
  let e164 = compact;
  if (compact.startsWith('0084')) e164 = `+${compact.slice(2)}`;
  else if (compact.startsWith('84')) e164 = `+${compact}`;
  else if (compact.startsWith('0')) e164 = `+84${compact.slice(1)}`;
  return /^\+84[35789]\d{8}$/.test(e164) ? e164 : null;
}

/** `+84912345678` → `+84 912 345 678`; any other text is shown as stored. */
export function formatVnMobile(phone) {
  const normalized = normalizeVnMobile(phone);
  return normalized ? `+84 ${normalized.slice(3, 6)} ${normalized.slice(6, 9)} ${normalized.slice(9)}` : (phone ?? '');
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/** `CustomerContactPhoneResponse` → `{ id, contactType, name, relationship, phone, primary, verified }`, or null without an ID or number. */
export function toContactPhone(raw) {
  const id = text(raw?.id);
  const phone = text(raw?.phone);
  if (!id || !phone) return null;
  return { id, contactType: text(raw.contactType), name: text(raw.name), relationship: text(raw.relationship) || null, phone, primary: raw.primary === true, verified: raw.unverified === false };
}

/** The numbers of one type, primary first. */
export const contactPhonesOfType = (phones, type) => (phones ?? []).filter((p) => p.contactType === type).sort((a, b) => Number(b.primary) - Number(a.primary));

/**
 * The form values → the request body, or a problem: `{ ok: true, body }` | `{ ok: false, field, problem }`. `problem` is 'name', 'phone',
 * 'relationship' or 'type'. The number is sent as +84 (the store keeps what it is sent).
 */
export function toContactPhoneBody({ contactType, name, relationship = '', phone, primary }) {
  if (!Object.hasOwn(ContactType, contactType ?? '')) return { ok: false, field: 'contactType', problem: 'type' };
  const trimmedName = text(name);
  if (!trimmedName || trimmedName.length > CONTACT_NAME_MAX) return { ok: false, field: 'name', problem: 'name' };
  const trimmedRelationship = text(relationship);
  if (trimmedRelationship.length > CONTACT_RELATIONSHIP_MAX) return { ok: false, field: 'relationship', problem: 'relationship' };
  const normalized = normalizeVnMobile(phone);
  if (!normalized) return { ok: false, field: 'phone', problem: 'phone' };
  return { ok: true, body: { contactType, name: trimmedName, ...(trimmedRelationship ? { relationship: trimmedRelationship } : {}), phone: normalized, ...(primary === true ? { primary: true } : {}) } };
}

/** The signed-in buyer's customer ID: the one in memory, or `POST /me/customer` once (idempotent) when it is missing. */
async function customerIdOf(apiClient) {
  if (useSessionStore.getState().status !== SessionStatus.SIGNED_IN) throw new ApiRequestError({ status: 401 });
  let id = useSessionStore.getState().customerId;
  let failure = null;
  if (!id) {
    failure = (await loadCustomer(apiClient)).error ?? null;
    id = useSessionStore.getState().customerId;
  }
  if (!id) throw failure ?? new ApiRequestError({ status: 500 });
  return id;
}
const base = async (apiClient) => `/customers/${encodeURIComponent(await customerIdOf(apiClient))}/contact-phones`;

export async function fetchContactPhones(apiClient, { signal } = {}) {
  const { data } = await apiClient.get(await base(apiClient), { signal });
  return (Array.isArray(data) ? data : []).map(toContactPhone).filter(Boolean);
}
export async function createContactPhone(apiClient, body) {
  const { data } = await apiClient.post(await base(apiClient), body);
  return toContactPhone(data);
}
export async function updateContactPhone(apiClient, id, body) {
  const { data } = await apiClient.put(`${await base(apiClient)}/${encodeURIComponent(id)}`, body);
  return toContactPhone(data);
}
export async function setPrimaryContactPhone(apiClient, id) {
  const { data } = await apiClient.put(`${await base(apiClient)}/${encodeURIComponent(id)}/primary`);
  return toContactPhone(data);
}
export async function deleteContactPhone(apiClient, id) {
  await apiClient.delete(`${await base(apiClient)}/${encodeURIComponent(id)}`);
}

/** Asks IAM to send the code to the contact's number. → `{ challengeId, phone, expiresAt (epoch ms) }`. */
export async function requestContactCode(apiClient, phone) {
  const normalized = normalizeVnMobile(phone);
  if (!normalized) throw new TypeError('Not a Vietnamese mobile number');
  const { data } = await apiClient.post('/auth/phone-verification', { phoneNumber: normalized, kind: 'CONTACT' });
  const expiresAt = Date.parse(data?.expiresAt);
  if (!text(data?.challengeId) || Number.isNaN(expiresAt)) throw new TypeError('Unreadable verification request');
  return { challengeId: data.challengeId, phone: normalized, expiresAt };
}

/** Sends the code, then links the verified number to the contact. The code is not kept. */
export async function verifyContactCode(apiClient, contactId, { challengeId, code }) {
  await apiClient.post('/auth/phone-verification/completion', { challengeId, code });
  const { data } = await apiClient.post(`${await base(apiClient)}/${encodeURIComponent(contactId)}/phone-verification`);
  return toContactPhone(data);
}

/**
 * What went wrong, for the screen's words: 'limit' (a create `409`: two numbers of the type already), 'invalid' (`400`, or a client check),
 * 'gone' (`404`: the contact or customer is no longer there), 'signIn', 'tooMany' (`429`), 'unavailable' (`503`), 'codeWrong' (`400` on the
 * code), 'codeExpired' (`410`), 'codeUsed' (`409` on the code), 'notVerified' (the link `409`), 'conflict' (any other `409`), or 'failed'.
 * `action`: 'create' | 'update' | 'primary' | 'delete' | 'code-request' | 'code' | 'link'.
 */
export function contactPhoneProblem(error, action = 'update') {
  if (!error) return null;
  if (error instanceof TypeError) return 'invalid';
  // 410 reads as a conflict kind in the client; the status tells it apart.
  if (error.status === 410) return 'codeExpired';
  switch (error.kind) {
    case ErrorKind.UNAUTHORIZED:
    case ErrorKind.FORBIDDEN:
      return 'signIn';
    case ErrorKind.NOT_FOUND:
      return 'gone';
    case ErrorKind.RATE_LIMITED:
      return 'tooMany';
    case ErrorKind.VALIDATION:
      return action === 'code' ? 'codeWrong' : 'invalid';
    case ErrorKind.CONFLICT:
      if (action === 'create') return 'limit';
      if (action === 'code') return 'codeUsed';
      if (action === 'link') return 'notVerified';
      return 'conflict';
    default:
      if (error.status === 503) return 'unavailable';
      return 'failed';
  }
}

/** The buyer's contact phones and every action on them. Reads nothing until signed in; each change reads the list again. */
export function useContactPhones() {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const signedIn = useSessionStore((s) => s.status) === SessionStatus.SIGNED_IN;
  const query = useQuery({ queryKey: contactPhoneKeys.all, queryFn: ({ signal }) => fetchContactPhones(apiClient, { signal }), enabled: signedIn });
  const refresh = () => queryClient.invalidateQueries({ queryKey: contactPhoneKeys.all });
  const useAction = (fn) => useMutation({ mutationFn: fn, onSuccess: refresh, onError: (error) => (error?.kind === ErrorKind.NOT_FOUND || error?.kind === ErrorKind.CONFLICT ? refresh() : undefined) });
  const create = useAction((body) => createContactPhone(apiClient, body));
  const update = useAction(({ id, body }) => updateContactPhone(apiClient, id, body));
  const primary = useAction((id) => setPrimaryContactPhone(apiClient, id));
  const remove = useAction((id) => deleteContactPhone(apiClient, id));
  const link = useAction(({ id, ...input }) => verifyContactCode(apiClient, id, input));
  return {
    isLoading: signedIn && query.isPending,
    error: query.error,
    onRetry: () => query.refetch(),
    phones: query.data ?? [],
    create: (body) => create.mutateAsync(body),
    update: (id, body) => update.mutateAsync({ id, body }),
    setPrimary: (id) => primary.mutateAsync(id),
    remove: (id) => remove.mutateAsync(id),
    requestCode: (phone) => requestContactCode(apiClient, phone),
    verify: (id, input) => link.mutateAsync({ id, ...input }),
    saving: create.isPending || update.isPending,
    busy: primary.isPending || remove.isPending || link.isPending,
    saveProblem: contactPhoneProblem(create.error ?? update.error, create.error ? 'create' : 'update'),
    resetSave: () => { create.reset(); update.reset(); },
    actionProblem: contactPhoneProblem(primary.error ?? remove.error, 'primary'),
    resetAction: () => { primary.reset(); remove.reset(); },
  };
}

/**
 * Drops the contact phones and the wallet balance (both are the buyer's own data) when the session's token changes or ends, so a buyer who
 * signs in on the same tab never sees an earlier buyer's. Mount once, inside the query client provider.
 */
export function useAccountCacheReset() {
  const queryClient = useQueryClient();
  const accessToken = useSessionStore((s) => s.accessToken);
  useEffect(
    () => () => {
      queryClient.removeQueries({ queryKey: contactPhoneKeys.all });
      queryClient.removeQueries({ queryKey: [...walletKeys.all, 'me'] });
    },
    [accessToken, queryClient],
  );
}
