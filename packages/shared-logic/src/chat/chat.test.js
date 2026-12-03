// @vitest-environment jsdom
import { ErrorKind } from '@mnd-market/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ApiClientProvider, createStorefrontApiClient } from '../api/storefront-api.js';
import { MOCK_CHAT_PURGED_ORDER, MOCK_SELLER_REPLY, createStorefrontMockFetch } from '../mocks/index.js';
import { createQueryClient } from '../query/query-client.js';
import { useSessionStore } from '../stores/session-store.js';
import { CHAT_TEXT_MAX, chatProblem, reportMessage, sendMessage, toChatMessage, toConversation, useOrderChat } from './chat.js';

// ADR-025 D6 (user decision 2026-12-03 (decision 24), M2-M5); PROVISIONAL contract (R39; backend ADR-084).
const client = () => createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: createStorefrontMockFetch() });
const wrapperFor = (api) => {
  const queryClient = createQueryClient({ queries: { retryDelay: 0 } });
  return ({ children }) => createElement(QueryClientProvider, { client: queryClient }, createElement(ApiClientProvider, { client: api }, children));
};

beforeEach(() => {
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

describe('readers', () => {
  it('keeps a conversation with its IDs, and a message only with a known sender, text and no hidden flag', () => {
    expect(toConversation({ id: 'c1', orderId: 'o1', purgeAt: '2027-03-01T00:00:00Z' })).toEqual({ id: 'c1', orderId: 'o1', purgeAt: '2027-03-01T00:00:00Z' });
    expect(toConversation({ id: 'c1' })).toBeNull();
    expect(toChatMessage({ id: 'm1', sender: 'seller', text: 'Xin chào', createdAt: '2026-12-03T01:00:00Z' })).toEqual({ id: 'm1', sender: 'seller', text: 'Xin chào', createdAt: '2026-12-03T01:00:00Z' });
    expect(toChatMessage({ id: 'm1', sender: 'robot', text: 'x' })).toBeNull();
    expect(toChatMessage({ id: 'm1', sender: 'buyer', text: 'x', hidden: true })).toBeNull();
    expect(toChatMessage({ id: 'm1', sender: 'buyer', text: '' })).toBeNull();
  });

  it('maps a failure to the screen\'s words', () => {
    expect(chatProblem(null)).toBeNull();
    expect(chatProblem({ kind: ErrorKind.NOT_FOUND })).toBe('ended');
    expect(chatProblem({ kind: ErrorKind.CONFLICT })).toBe('closed');
    expect(chatProblem({ kind: ErrorKind.RATE_LIMITED })).toBe('tooFast');
    expect(chatProblem({ kind: ErrorKind.UNAUTHORIZED })).toBe('signIn');
    expect(chatProblem({ kind: ErrorKind.SERVER })).toBe('failed');
    expect(chatProblem(new TypeError('x'))).toBe('invalid');
  });

  it('never sends an empty or over-long text, or an unknown report reason', async () => {
    const api = client();
    await expect(sendMessage(api, 'c1', '   ')).rejects.toThrow(TypeError);
    await expect(sendMessage(api, 'c1', 'x'.repeat(CHAT_TEXT_MAX + 1))).rejects.toThrow(TypeError);
    await expect(reportMessage(api, 'c1', 'm1', { reason: 'rude' })).rejects.toThrow('Unknown report reason');
    await expect(reportMessage(api, 'c1', 'm1', { reason: 'spam', note: 'x'.repeat(201) })).rejects.toThrow('at most 200');
  });
});

describe('useOrderChat', () => {
  it('reads nothing while signed out', () => {
    const { result } = renderHook(() => useOrderChat('order_mock_paid'), { wrapper: wrapperFor(client()) });
    expect(result.current.enabled).toBe(false);
    expect(result.current.conversation).toBeNull();
  });

  it('has no conversation until the buyer starts one; then sends, gets the stall\'s reply, and reports it', async () => {
    useSessionStore.getState().signIn('jwt-1');
    const { result } = renderHook(() => useOrderChat('order_mock_paid'), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.conversation).toBeNull();
    await act(() => result.current.start());
    await waitFor(() => expect(result.current.conversation?.orderId).toBe('order_mock_paid'));
    await act(() => result.current.send('  Cho mình hỏi giờ giao  '));
    await waitFor(() => expect(result.current.messages.map((m) => [m.sender, m.text])).toEqual([['buyer', 'Cho mình hỏi giờ giao'], ['seller', MOCK_SELLER_REPLY]]));
    const reply = result.current.messages[1];
    await act(() => result.current.report(reply.id, { reason: 'spam' }));
    await waitFor(() => expect(result.current.reported[reply.id]).toBe(true));
    // Only the stall's messages can be reported.
    await act(() => result.current.report(result.current.messages[0].id, { reason: 'spam' }).catch(() => {}));
    await waitFor(() => expect(result.current.reportProblem).toBe('failed'));
  });

  it('an order past its purge window cannot be opened', async () => {
    useSessionStore.getState().signIn('jwt-1');
    const { result } = renderHook(() => useOrderChat(MOCK_CHAT_PURGED_ORDER), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(() => result.current.start().catch(() => {}));
    await waitFor(() => expect(result.current.startProblem).toBe('ended'));
  });
});
