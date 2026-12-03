// The buyer's in-app inbox and the promotions opt-in (ADR-025 D7; user decision 2026-12-03 (decision 24), M6, M7).
// Built (backend ADR-085, E21-T01; `BuyerInboxController`, read in `/mnd-store-api`):
// - `GET /me/notifications?cursor&limit` (limit 1-50, default 20), newest first → each `{ id, event, title: { vi, en },
//   body: { vi, en }, data: { path }, createdAt, readAt | null }`; `meta.cursor` is the next page's opaque cursor (absent
//   on the last page) and `meta.unreadCount` is the buyer's total unread count.
// - `POST /me/notifications/{id}/read` → the item; `POST /me/notifications/read-all` → `{ updated }`.
// - `GET`/`PUT /me/notification-preferences`: the channel `promotions` is opt-in, so `optedOut: false` is opted in and no
//   row means opted out (the reverse of `web_push`; backend ADR-085 B4).
// The text is the backend's fixed text, the same as the push; it holds no personal data (backend ADR-082 D8). The client
// shows the Vietnamese text and never logs a message. Retention is 30 days on the backend (B6, an ASSUMPTION there, needs user confirmation); the inbox page says so.
// Checked against the final answer (run 21): events include `payment_reminder`, `chat_message` (path `/orders/{id}`), `survey_reminder`,
// `promotion`; an unknown event keeps its text; no customer profile is `409` (the screen's generic error).
import { useMutation, useQuery, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';

export const inboxKeys = createQueryKeys('inbox');
export const INBOX_PAGE_SIZE = 20;
export const PROMOTIONS_CHANNEL = 'promotions';
const PREFERENCES_KEY = ['inbox', 'preferences'];
const UNREAD_KEY = ['inbox', 'unread'];

const text = (value) => (typeof value === 'string' ? value.trim() : '');
/** App paths a message may open. The backend allow-lists its own paths; this is the client's second check. */
const OPENABLE_PATH = /^\/(orders|bookings|surveys)(\/[A-Za-z0-9_-]+)*$/;

/**
 * One inbox item, or null when it has no ID. `path` is null unless it is an in-app path the client opens
 * (`/orders…`, `/bookings…`, `/surveys…`); the message is still shown without a link.
 * @returns {{ id: string, event: string, title: string, body: string, path: string|null, createdAt: string|null, readAt: string|null, read: boolean }|null}
 */
export function toInboxItem(raw) {
  const id = text(raw?.id);
  if (!id) return null;
  const path = text(raw.data?.path);
  const readAt = text(raw.readAt) || null;
  return {
    id,
    event: text(raw.event),
    title: text(raw.title?.vi) || 'Thông báo mới',
    body: text(raw.body?.vi),
    path: OPENABLE_PATH.test(path) ? path : null,
    createdAt: text(raw.createdAt) || null,
    readAt,
    read: readAt !== null,
  };
}

const count = (value) => (Number.isSafeInteger(value) && value > 0 ? value : 0);

/** @returns {Promise<{ items: object[], nextCursor: string|null, unreadCount: number }>} */
export async function fetchInboxPage(apiClient, { cursor = null, limit = INBOX_PAGE_SIZE, signal } = {}) {
  const query = cursor ? { cursor, limit } : { limit };
  const { data, meta } = await apiClient.get('/me/notifications', { query, signal });
  return {
    items: (Array.isArray(data) ? data : []).map(toInboxItem).filter(Boolean),
    nextCursor: text(meta?.cursor) || null,
    unreadCount: count(meta?.unreadCount),
  };
}

export const markInboxRead = (apiClient, id) => apiClient.post(`/me/notifications/${encodeURIComponent(id)}/read`);
export const markAllInboxRead = (apiClient) => apiClient.post('/me/notifications/read-all');

/** True when the buyer opted in to promotions; opted out when the answer says nothing (backend ADR-085 B4). */
export function toPromotionsOptedIn(raw) {
  const rows = Array.isArray(raw?.channels) ? raw.channels : [];
  return rows.some((row) => row?.channel === PROMOTIONS_CHANNEL && row.optedOut === false);
}

export async function fetchPromotionsOptedIn(apiClient, { signal } = {}) {
  const { data } = await apiClient.get('/me/notification-preferences', { signal });
  return toPromotionsOptedIn(data);
}

export async function savePromotionsOptedIn(apiClient, optedIn) {
  await apiClient.put('/me/notification-preferences', { channel: PROMOTIONS_CHANNEL, optedOut: !optedIn });
}

const useSignedIn = () => useSessionStore((s) => s.status) === SessionStatus.SIGNED_IN;

/**
 * The inbox list, newest first, with "load more". Items repeated on a later page are shown once.
 * @returns props for `InboxList` from `@mnd-market/ui`, minus the handlers
 */
export function useInbox() {
  const apiClient = useApiClient();
  const signedIn = useSignedIn();
  const query = useInfiniteQuery({
    queryKey: inboxKeys.list({}),
    queryFn: ({ pageParam, signal }) => fetchInboxPage(apiClient, { cursor: pageParam, signal }),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: signedIn,
  });
  const seen = new Set();
  const items = (query.data?.pages ?? []).flatMap((page) => page.items).filter((item) => !seen.has(item.id) && seen.add(item.id));
  return {
    items: query.data ? items : undefined,
    unreadCount: query.data?.pages[0]?.unreadCount ?? 0,
    isLoading: query.isPending && signedIn,
    error: query.error,
    onRetry: () => query.refetch(),
    hasMore: Boolean(query.hasNextPage),
    isLoadingMore: query.isFetchingNextPage,
    onLoadMore: () => query.fetchNextPage(),
  };
}

/** The unread count for the badge: one small read, only while signed in. 0 until known or when the read fails. */
export function useInboxUnreadCount() {
  const apiClient = useApiClient();
  const signedIn = useSignedIn();
  const query = useQuery({
    queryKey: UNREAD_KEY,
    queryFn: async ({ signal }) => (await fetchInboxPage(apiClient, { limit: 1, signal })).unreadCount,
    enabled: signedIn,
    staleTime: 30 * 1000,
  });
  return signedIn ? (query.data ?? 0) : 0;
}

/** Mark one item read, or all; each refreshes the list and the badge. */
export function useInboxActions() {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: inboxKeys.all });
  const one = useMutation({ mutationFn: (id) => markInboxRead(apiClient, id), onSettled: refresh });
  const all = useMutation({ mutationFn: () => markAllInboxRead(apiClient), onSettled: refresh });
  return { markRead: one.mutateAsync, markAllRead: all.mutateAsync, isMarkingAll: all.isPending, error: one.error ?? all.error };
}

/** The promotions opt-in (off until the buyer turns it on) and the call that changes it. */
export function usePromotionsOptIn() {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const signedIn = useSignedIn();
  const query = useQuery({ queryKey: PREFERENCES_KEY, queryFn: ({ signal }) => fetchPromotionsOptedIn(apiClient, { signal }), enabled: signedIn });
  const mutation = useMutation({
    mutationFn: (optedIn) => savePromotionsOptedIn(apiClient, optedIn),
    onSuccess: (_, optedIn) => queryClient.setQueryData(PREFERENCES_KEY, optedIn),
  });
  return { optedIn: query.data ?? false, isLoading: query.isPending && signedIn, error: query.error ?? mutation.error, setOptedIn: mutation.mutateAsync, isSaving: mutation.isPending };
}

/** Forgets every inbox read when the session changes, so another buyer never sees the last buyer's messages. */
export function useInboxCacheReset() {
  const queryClient = useQueryClient();
  const accessToken = useSessionStore((s) => s.accessToken);
  useEffect(() => () => queryClient.removeQueries({ queryKey: inboxKeys.all }), [accessToken, queryClient]);
}
