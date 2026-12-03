// Order chat with the stall (ADR-025 D6; user decision 2026-12-03 (decision 24), M2-M5; backend ADR-084, R39).
// Decided: one conversation per order, opened only by the buyer, text only, a buyer report reviewed by platform staff, and
// the transcript kept 90 days after the order closes, then purged.
// PROVISIONAL (backend ADR-084 is approved but E21-T02, the buyer routes, is not committed in `/mnd-store-api` yet; the
// shapes below follow our R39 request and the ADR's choices A2, A5, A6, and each is an ASSUMPTION until the backend
// documents it): `GET /me/conversations` → `[{ id, orderId, purgeAt | null }]`; `POST /me/orders/{orderId}/conversation`
// → the conversation (a second open returns the same one; `404` for an order past its purge window); `GET
// /me/conversations/{id}/messages` → `[{ id, sender: 'buyer' | 'seller', text, createdAt }]` oldest first (hidden messages
// are not returned); `POST /me/conversations/{id}/messages { text }` (1-1000 characters after trim; `429` over 20 a
// minute; `409` `conversationClosed`); `POST /me/conversations/{id}/messages/{messageId}/report { reason, note? }`
// (`spam|abuse|scam|other`, note at most 200 characters; one open report per message, idempotent).
// Personal data: message text may hold personal data the buyer typed. It lives in the query cache only, is never logged,
// never put in a URL or query key, and never persisted on the client. No phone number or address field exists in this contract.
import { ErrorKind } from '@mnd-market/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';

export const chatKeys = createQueryKeys('chat');
/** ASSUMPTION (backend ADR-084 A2): 1 to 1000 characters after trim. */
export const CHAT_TEXT_MAX = 1000;
/** ASSUMPTION (backend ADR-084 A6): an optional note of at most 200 characters. */
export const CHAT_NOTE_MAX = 200;
/** User decision 2026-12-03 (decision 24), M4. */
export const CHAT_RETENTION_DAYS = 90;
/** ASSUMPTION: how often an open conversation is read again (the Mini App has no push for chat). */
export const CHAT_POLL_MS = 15000;
export const CHAT_REPORT_REASONS = Object.freeze([
  { value: 'spam', label: 'Spam hoặc quảng cáo' },
  { value: 'abuse', label: 'Xúc phạm hoặc quấy rối' },
  { value: 'scam', label: 'Có dấu hiệu lừa đảo' },
  { value: 'other', label: 'Lý do khác' },
]);

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/** @returns {{ id: string, orderId: string, purgeAt: string|null }|null} */
export function toConversation(raw) {
  const id = text(raw?.id);
  const orderId = text(raw?.orderId);
  return id && orderId ? { id, orderId, purgeAt: text(raw.purgeAt) || null } : null;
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
  const { data } = await apiClient.get('/me/conversations', { signal });
  return (Array.isArray(data) ? data : []).map(toConversation).find((c) => c?.orderId === orderId) ?? null;
}

export async function openConversation(apiClient, orderId) {
  const { data } = await apiClient.post(`/me/orders/${encodeURIComponent(orderId)}/conversation`);
  return toConversation(data);
}

export async function fetchMessages(apiClient, conversationId, { signal } = {}) {
  const { data } = await apiClient.get(`/me/conversations/${encodeURIComponent(conversationId)}/messages`, { signal });
  return (Array.isArray(data) ? data : []).map(toChatMessage).filter(Boolean);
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

/** What went wrong, for the screen's words: 'ended' (404), 'closed' (409), 'tooFast' (429), 'signIn', or 'failed'. */
export function chatProblem(error) {
  if (!error) return null;
  if (error instanceof TypeError) return 'invalid';
  switch (error.kind) {
    case ErrorKind.NOT_FOUND:
      return 'ended';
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
  const conversationKey = chatKeys.detail(orderId);
  const conversation = useQuery({ queryKey: conversationKey, queryFn: ({ signal }) => fetchConversationFor(apiClient, orderId, { signal }), enabled: active });
  const conversationId = conversation.data?.id ?? null;
  const messagesKey = chatKeys.list({ conversationId });
  const messages = useQuery({ queryKey: messagesKey, queryFn: ({ signal }) => fetchMessages(apiClient, conversationId, { signal }), enabled: active && Boolean(conversationId), refetchInterval: CHAT_POLL_MS });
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
    messages: messages.data ?? [],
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
