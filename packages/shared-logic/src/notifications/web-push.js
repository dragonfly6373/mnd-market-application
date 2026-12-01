// Order notifications by Web Push (Storefront SAD §4 J7; ADR-003 D7; E02-T12). `buyer-web` only: the Mini App has
// no order notifications until the backend adds the Zalo channel (backend ADR-050 D7).
// - Accepted, NOT BUILT (backend ADR-050 D4, D5; E15-T04, E15-T08, E08-T16 not started): the routes and verbs below.
//   The backend names them, but documents none of the response bodies; our R22 asks. PROVISIONAL until answered:
//   - `GET /notifications/web-push/vapid-public-key` → `{ publicKey }` (a base64url P-256 point). Needs the key or a session.
//   - `POST /me/push-subscriptions` with a standard `PushSubscription` JSON `{ endpoint, keys: { p256dh, auth } }`
//     → `{ id }`. Idempotent on the endpoint, at most 10 per buyer; `422` for an endpoint host the backend does not allow.
//   - `DELETE /me/push-subscriptions/{id}`; `404` when the subscription is already gone.
//   - `GET /me/notification-preferences` → `{ channels: [{ channel: 'web_push', optedOut }] }` and
//     `PUT /me/notification-preferences` `{ channel: 'web_push', optedOut }`. The default is opted in.
// Personal data: the push endpoint and its keys identify one browser. They go to the backend and nowhere else:
// never logged, never in a query key, never in storage. The subscription ID is kept in the query cache only.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';

export const pushKeys = createQueryKeys('web-push');
export const WEB_PUSH_CHANNEL = 'web_push';

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

/** The VAPID public key as the bytes `PushManager.subscribe` wants (`applicationServerKey`), or null when it is not base64url. */
export function vapidKeyBytes(publicKey) {
  const value = text(publicKey);
  if (!BASE64URL.test(value)) return null;
  const base64 = value.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** The server's key, or null when the answer has none (the channel is off or the answer is unreadable). */
export function toVapidKey(raw) {
  const key = text(raw?.publicKey);
  return key !== '' && vapidKeyBytes(key) !== null ? key : null;
}

/**
 * The body of `POST /me/push-subscriptions`: only the endpoint and the two keys of a browser's `PushSubscription`
 * (its `toJSON()`), nothing else, or null when it lacks any of them or the endpoint is not `https`.
 */
export function toSubscriptionBody(subscription) {
  const json = typeof subscription?.toJSON === 'function' ? subscription.toJSON() : subscription;
  const endpoint = text(json?.endpoint);
  const p256dh = text(json?.keys?.p256dh);
  const auth = text(json?.keys?.auth);
  if (!/^https:\/\//.test(endpoint) || p256dh === '' || auth === '') return null;
  return { endpoint, keys: { p256dh, auth } };
}

/** Whether the buyer has opted out of Web Push; opted in when the answer says nothing (backend ADR-050 D5). */
export function toPushOptedOut(raw) {
  const rows = Array.isArray(raw?.channels) ? raw.channels : [];
  return rows.some((row) => row?.channel === WEB_PUSH_CHANNEL && row.optedOut === true);
}

export async function fetchVapidKey(apiClient, { signal } = {}) {
  try {
    const { data } = await apiClient.get('/notifications/web-push/vapid-public-key', { signal });
    return toVapidKey(data);
  } catch (error) {
    // PROVISIONAL (R22): a backend with the channel off (`store.notifications.web-push.enabled=false`) is taken to answer 404.
    if (error?.kind === ErrorKind.NOT_FOUND) return null;
    throw error;
  }
}

/** Registers the subscription; resolves to its backend ID, or null when the answer carries none. */
export async function saveSubscription(apiClient, subscription) {
  const body = toSubscriptionBody(subscription);
  if (!body) throw new TypeError('The browser subscription is not usable');
  const { data } = await apiClient.post('/me/push-subscriptions', body);
  return text(data?.id) || null;
}

/** Removes the subscription; one that is already gone (`404`) counts as removed. */
export async function removeSubscription(apiClient, id) {
  try {
    await apiClient.delete(`/me/push-subscriptions/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error?.kind !== ErrorKind.NOT_FOUND) throw error;
  }
}

export async function fetchPushOptedOut(apiClient, { signal } = {}) {
  const { data } = await apiClient.get('/me/notification-preferences', { signal });
  return toPushOptedOut(data);
}

export async function savePushOptedOut(apiClient, optedOut) {
  await apiClient.put('/me/notification-preferences', { channel: WEB_PUSH_CHANNEL, optedOut: Boolean(optedOut) });
}

/** The buyer's opt-out for Web Push, and the call that changes it. */
export function usePushPreference() {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const status = useSessionStore((s) => s.status);
  const key = pushKeys.detail('preference');
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => fetchPushOptedOut(apiClient, { signal }), enabled: status === SessionStatus.SIGNED_IN });
  const mutation = useMutation({
    mutationFn: (optedOut) => savePushOptedOut(apiClient, optedOut),
    onSuccess: (_, optedOut) => queryClient.setQueryData(key, optedOut),
  });
  return { optedOut: query.data ?? false, isLoading: query.isPending && status === SessionStatus.SIGNED_IN, error: query.error, setOptedOut: mutation.mutateAsync, isSaving: mutation.isPending };
}

/** Thrown by turnOn when the backend has the Web Push channel off (no VAPID key). */
export class PushChannelOffError extends Error {
  constructor() {
    super('The Web Push channel is not available');
    this.name = 'PushChannelOffError';
  }
}

/**
 * Subscribe and unsubscribe against the backend, with the browser half passed in, because shared-logic holds no DOM
 * code. The subscription ID is never stored: removing re-registers the browser's own subscription, which the backend
 * answers idempotently on the endpoint (ADR-050 D4) with the same ID, and then deletes it.
 */
export function usePushActions() {
  const apiClient = useApiClient();
  return {
    /** @param {(applicationServerKey: Uint8Array) => Promise<PushSubscription>} subscribe */
    async turnOn(subscribe) {
      const key = await fetchVapidKey(apiClient);
      if (!key) throw new PushChannelOffError();
      await saveSubscription(apiClient, await subscribe(vapidKeyBytes(key)));
    },
    /** @param {PushSubscription|null} current the browser's subscription @param {() => Promise<unknown>} unsubscribe */
    async turnOff(current, unsubscribe) {
      if (current) {
        const id = await saveSubscription(apiClient, current);
        if (id) await removeSubscription(apiClient, id);
      }
      await unsubscribe();
    },
  };
}
