// Order chat with the stall (ADR-025 D6, ADR-026; user decision 2026-12-03 (decision 24), M2-M5; backend ADR-084, R39 built in E21-T02).
// Built routes (backend `MARKET-REQ-2026-12-03-buyer-seller-chat.ANSWER.md`): `POST /me/orders/{orderId}/conversation` (`201`
// created, `200` existed; `404 orderNotFound`, `404 conversationExpired` once the order closed over 90 days ago) → `{ id, orderId,
// storeId, createdAt, lastMessageAt | null }`; `GET /me/conversations?limit` (1-100, default 30); `GET
// /me/conversations/{id}/messages?cursor&limit` → `[{ id, sender: 'buyer' | 'seller', text, createdAt }]` NEWEST first, `meta.cursor`
// null on the last page, hidden messages never returned; `POST /me/conversations/{id}/messages { text }` (`201`; 1-1000 characters
// after trim: `400 invalidText`; `409 orderClosed`; `429 rateLimited` over 20 a minute per conversation); `POST
// /me/conversations/{id}/messages/{messageId}/report { reason, note? }` (`201`; `spam|abuse|scam|other`, note at most 200; idempotent;
// `409 ownMessage` for a buyer message; `404 messageNotFound`). Refusals carry `errors[0].reason`; a conversation or order that is not
// the buyer's is a plain `404`. Limits and the refusal reasons are the backend's ASSUMPTIONs (rate limit, 1000 characters, "closed")
// until the user confirms them (ADR-084 §3, §5).
// History: the screen reads the newest page and polls it; older pages are read on request through `meta.cursor` and kept in the
// screen's memory beside it (never in a query key).
// Personal data: message text may hold personal data the buyer typed. It lives in the query cache and the screen's memory only, is
// never logged, never put in a URL or query key, and never persisted on the client. No phone number or address field exists in this contract.
import { ErrorKind } from '@mnd-market/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';

export const chatKeys = createQueryKeys('chat');
/** Backend ADR-084: 1 to 1000 characters after trim (`400 invalidText`). */
export const CHAT_TEXT_MAX = 1000;
/** Backend ADR-084: an optional report note of at most 200 characters. */
export const CHAT_NOTE_MAX = 200;
/** User decision 2026-12-03 (decision 24), M4. */
export const CHAT_RETENTION_DAYS = 90;
/** How often an open conversation is read again (the Mini App has no push for chat). */
export const CHAT_POLL_MS = 15000;
/** The page size read for the conversation list and for the messages (the backend caps both at 100). */
export const CHAT_PAGE_SIZE = 100;
export const CHAT_REPORT_REASONS = Object.freeze([
  { value: 'spam', label: 'Spam hoặc quảng cáo' },
  { value: 'abuse', label: 'Xúc phạm hoặc quấy rối' },
  { value: 'scam', label: 'Có dấu hiệu lừa đảo' },
  { value: 'other', label: 'Lý do khác' },
]);

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/** @returns {{ id: string, orderId: string, storeId: string|null, createdAt: string|null, lastMessageAt: string|null }|null} */
export function toConversation(raw) {
  const id = text(raw?.id);
  const orderId = text(raw?.orderId);
  return id && orderId ? { id, orderId, storeId: text(raw.storeId) || null, createdAt: text(raw.createdAt) || null, lastMessageAt: text(raw.lastMessageAt) || null } : null;
}

/** @returns {{ id: string, sender: 'buyer'|'seller', text: string, createdAt: string|null }|null} */
export function toChatMessage(raw) {
  const id = text(raw?.id);
  const sender = raw?.sender === 'buyer' || raw?.sender === 'seller' ? raw.sender : null;
  const body = typeof raw?.text === 'string' ? raw.text : '';
  if (!id || !sender || body === '' || raw.hidden === true) return null;
  return { id, sender, text: body, createdAt: text(raw.createdAt) || null };
}

export async function fetchConversationFor(apiClient, orderId, { signal } = {}) {
  const { data } = await apiClient.get('/me/conversations', { query: { limit: CHAT_PAGE_SIZE }, signal });
  return (Array.isArray(data) ? data : []).map(toConversation).find((c) => c?.orderId === orderId) ?? null;
}

export async function openConversation(apiClient, orderId) {
  const { data } = await apiClient.post(`/me/orders/${encodeURIComponent(orderId)}/conversation`);
  return toConversation(data);
}

/**
 * One page of messages, oldest first, and the cursor of the next OLDER page (`null` on the last page). The backend sends the newest
 * first with `meta.cursor` (backend ADR-084); the first page has no cursor.
 * @returns {Promise<{ messages: Array<ReturnType<typeof toChatMessage>>, cursor: string|null }>}
 */
export async function fetchMessages(apiClient, conversationId, { cursor = null, limit = CHAT_PAGE_SIZE, signal } = {}) {
  const query = cursor ? { limit, cursor } : { limit };
  const { data, meta } = await apiClient.get(`/me/conversations/${encodeURIComponent(conversationId)}/messages`, { query, signal });
  const next = typeof meta?.cursor === 'string' && meta.cursor.trim() !== '' ? meta.cursor : null;
  return { messages: (Array.isArray(data) ? data : []).map(toChatMessage).filter(Boolean).reverse(), cursor: next };
}

/** Sends a trimmed text; an empty or over-long text never leaves the client. */
export async function sendMessage(apiClient, conversationId, rawText) {
  const body = text(rawText);
  if (body === '' || body.length > CHAT_TEXT_MAX) throw new TypeError(`A message is 1 to ${CHAT_TEXT_MAX} characters`);
  const { data } = await apiClient.post(`/me/conversations/${encodeURIComponent(conversationId)}/messages`, { text: body });
  return toChatMessage(data);
}

export async function reportMessage(apiClient, conversationId, messageId, { reason, note = '' }) {
  if (!CHAT_REPORT_REASONS.some((r) => r.value === reason)) throw new TypeError('Unknown report reason');
  const trimmed = text(note);
  if (trimmed.length > CHAT_NOTE_MAX) throw new TypeError(`A note is at most ${CHAT_NOTE_MAX} characters`);
  await apiClient.post(`/me/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/report`, trimmed ? { reason, note: trimmed } : { reason });
}

/**
 * What went wrong, for the screen's words, from the backend's refusal `reason` first and then the status: 'ended'
 * (`conversationExpired`), 'closed' (`orderClosed`, any other `409`), 'tooFast' (`rateLimited`, 429), 'invalid' (`invalidText`, a
 * client check), 'ownMessage' (`ownMessage`), 'notFound' (`orderNotFound`, `conversationNotFound`, `messageNotFound`, any other 404),
 * 'signIn', or 'failed'.
 */
export function chatProblem(error) {
  if (!error) return null;
  if (error instanceof TypeError) return 'invalid';
  const reasoned = (name) => typeof error.hasReason === 'function' && error.hasReason(name);
  if (reasoned('conversationExpired')) return 'ended';
  if (reasoned('orderClosed')) return 'closed';
  if (reasoned('rateLimited')) return 'tooFast';
  if (reasoned('invalidText')) return 'invalid';
  if (reasoned('ownMessage')) return 'ownMessage';
  switch (error.kind) {
    case ErrorKind.NOT_FOUND:
      return 'notFound';
    case ErrorKind.CONFLICT:
      return 'closed';
    case ErrorKind.RATE_LIMITED:
      return 'tooFast';
    case ErrorKind.UNAUTHORIZED:
    case ErrorKind.FORBIDDEN:
      return 'signIn';
    default:
      return 'failed';
  }
}

/**
 * The chat of one order: the conversation (when the buyer has opened one), its messages, and the three actions.
 * Reads nothing until `enabled`. Messages are read again every `CHAT_POLL_MS` while the screen is visible.
 */
export function useOrderChat(orderId, { enabled = true } = {}) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const signedIn = useSessionStore((s) => s.status) === SessionStatus.SIGNED_IN;
  const active = enabled && signedIn && Boolean(orderId);
  const [reported, setReported] = useState({});
  // Older pages read on request: { conversationId, pages (each oldest first, the oldest page first), cursor } (`undefined` cursor = none read yet).
  const [older, setOlder] = useState({ conversationId: null, pages: [], cursor: undefined });
  const conversationKey = chatKeys.detail(orderId);
  const conversation = useQuery({ queryKey: conversationKey, queryFn: ({ signal }) => fetchConversationFor(apiClient, orderId, { signal }), enabled: active });
  const conversationId = conversation.data?.id ?? null;
  const messagesKey = chatKeys.list({ conversationId });
  const messages = useQuery({ queryKey: messagesKey, queryFn: ({ signal }) => fetchMessages(apiClient, conversationId, { signal }), enabled: active && Boolean(conversationId), refetchInterval: CHAT_POLL_MS });
  const olderRead = older.conversationId === conversationId ? older : { pages: [], cursor: undefined };
  const nextCursor = olderRead.cursor === undefined ? (messages.data?.cursor ?? null) : olderRead.cursor;
  const loadOlder = useMutation({
    mutationFn: () => fetchMessages(apiClient, conversationId, { cursor: nextCursor }),
    onSuccess: (page) => setOlder((current) => {
      const base = current.conversationId === conversationId ? current : { pages: [] };
      return { conversationId, pages: [page.messages, ...base.pages], cursor: page.cursor };
    }),
  });
  const history = (() => {
    const seen = new Set();
    return [...olderRead.pages.flat(), ...(messages.data?.messages ?? [])].filter((m) => !seen.has(m.id) && seen.add(m.id));
  })();
  const start = useMutation({ mutationFn: () => openConversation(apiClient, orderId), onSuccess: (opened) => queryClient.setQueryData(conversationKey, opened) });
  const send = useMutation({ mutationFn: (body) => sendMessage(apiClient, conversationId, body), onSettled: () => queryClient.invalidateQueries({ queryKey: messagesKey }) });
  const report = useMutation({
    mutationFn: ({ messageId, ...rest }) => reportMessage(apiClient, conversationId, messageId, rest),
    onSuccess: (_, { messageId }) => setReported((current) => ({ ...current, [messageId]: true })),
  });
  return {
    enabled: active,
    isLoading: active && (conversation.isPending || (Boolean(conversationId) && messages.isPending)),
    error: conversation.error ?? messages.error,
    onRetry: () => (conversation.error ? conversation.refetch() : messages.refetch()),
    conversation: conversation.data ?? null,
    messages: history,
    hasOlder: nextCursor !== null,
    loadOlder: () => loadOlder.mutateAsync(),
    loadingOlder: loadOlder.isPending,
    olderProblem: chatProblem(loadOlder.error),
    reported,
    start: () => start.mutateAsync(),
    starting: start.isPending,
    startProblem: chatProblem(start.error),
    send: (body) => send.mutateAsync(body),
    sending: send.isPending,
    sendProblem: chatProblem(send.error),
    report: (messageId, input) => report.mutateAsync({ messageId, ...input }),
    reporting: report.isPending,
    reportProblem: chatProblem(report.error),
    resetReport: report.reset,
  };
}

/** Forgets every chat read when the session changes, so another buyer never sees the last buyer's messages. */
export function useChatCacheReset() {
  const queryClient = useQueryClient();
  const accessToken = useSessionStore((s) => s.accessToken);
  useEffect(() => () => queryClient.removeQueries({ queryKey: chatKeys.all }), [accessToken, queryClient]);
}
