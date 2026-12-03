// @vitest-environment jsdom
import { ErrorKind } from '@mnd-market/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ApiClientProvider, createStorefrontApiClient } from '../api/storefront-api.js';
import { MOCK_CHAT_CLOSED_ORDER, MOCK_CHAT_PURGED_ORDER, MOCK_CHAT_RATE_LIMIT, MOCK_SELLER_REPLY, createStorefrontMockFetch } from '../mocks/index.js';
import { createQueryClient } from '../query/query-client.js';
import { useSessionStore } from '../stores/session-store.js';
import { CHAT_TEXT_MAX, chatProblem, reportMessage, sendMessage, toChatMessage, toConversation, useOrderChat } from './chat.js';

// ADR-025 D6 (user decision 2026-12-03 (decision 24), M2-M5); the built contract (R39; backend ADR-084; E08-T06).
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
    expect(toConversation({ id: 'c1', orderId: 'o1', storeId: 's1', createdAt: '2026-12-03T01:00:00Z', lastMessageAt: null })).toEqual({ id: 'c1', orderId: 'o1', storeId: 's1', createdAt: '2026-12-03T01:00:00Z', lastMessageAt: null });
    expect(toConversation({ id: 'c1' })).toBeNull();
    expect(toChatMessage({ id: 'm1', sender: 'seller', text: 'Xin chào', createdAt: '2026-12-03T01:00:00Z' })).toEqual({ id: 'm1', sender: 'seller', text: 'Xin chào', createdAt: '2026-12-03T01:00:00Z' });
    expect(toChatMessage({ id: 'm1', sender: 'robot', text: 'x' })).toBeNull();
    expect(toChatMessage({ id: 'm1', sender: 'buyer', text: 'x', hidden: true })).toBeNull();
    expect(toChatMessage({ id: 'm1', sender: 'buyer', text: '' })).toBeNull();
  });

  it('maps a failure to the screen\'s words', () => {
    expect(chatProblem(null)).toBeNull();
    expect(chatProblem({ kind: ErrorKind.NOT_FOUND })).toBe('notFound');
    expect(chatProblem({ kind: ErrorKind.CONFLICT })).toBe('closed');
    const reasoned = (kind, reason) => ({ kind, hasReason: (name) => name === reason });
    expect(chatProblem(reasoned(ErrorKind.NOT_FOUND, 'conversationExpired'))).toBe('ended');
    expect(chatProblem(reasoned(ErrorKind.CONFLICT, 'orderClosed'))).toBe('closed');
    expect(chatProblem(reasoned(ErrorKind.CONFLICT, 'ownMessage'))).toBe('ownMessage');
    expect(chatProblem(reasoned(ErrorKind.RATE_LIMITED, 'rateLimited'))).toBe('tooFast');
    expect(chatProblem(reasoned(ErrorKind.VALIDATION, 'invalidText'))).toBe('invalid');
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
    await waitFor(() => expect(result.current.reportProblem).toBe('ownMessage'));
  });

  it('lists the messages oldest first although the backend sends the newest first', async () => {
    useSessionStore.getState().signIn('jwt-1');
    const { result } = renderHook(() => useOrderChat('order_mock_paid'), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(() => result.current.start());
    await waitFor(() => expect(result.current.conversation).not.toBeNull());
    await act(() => result.current.send('Một'));
    await act(() => result.current.send('Hai'));
    await waitFor(() => expect(result.current.messages.map((m) => m.text)).toEqual(['Một', MOCK_SELLER_REPLY, 'Hai']));
  });

  it('reads older messages through meta.cursor on request, oldest first, and says when there are no more', async () => {
    useSessionStore.getState().signIn('jwt-1');
    const mock = createStorefrontMockFetch();
    const urls = [];
    // The hook reads 100 at a time: the mock is asked for 2, so a third message is on an older page.
    const fetchImpl = (url, init) => {
      const small = String(url).replace('limit=100', 'limit=2');
      if (/\/messages\?/.test(small)) urls.push(small);
      return mock(small, init);
    };
    const api = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl });
    const { result } = renderHook(() => useOrderChat('order_mock_paid'), { wrapper: wrapperFor(api) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(() => result.current.start());
    await waitFor(() => expect(result.current.conversation).not.toBeNull());
    expect(result.current.hasOlder).toBe(false);
    await act(() => result.current.send('Một'));
    await act(() => result.current.send('Hai'));
    await waitFor(() => expect(result.current.messages.map((m) => m.text)).toEqual([MOCK_SELLER_REPLY, 'Hai']));
    expect(result.current.hasOlder).toBe(true);
    expect(urls.at(-1)).not.toContain('cursor=');

    await act(() => result.current.loadOlder());
    expect(result.current.messages.map((m) => m.text)).toEqual(['Một', MOCK_SELLER_REPLY, 'Hai']);
    expect(urls.at(-1)).toContain('cursor=o2');
    expect(result.current.hasOlder).toBe(false);
  });

  it('keeps the messages and says so when an older page cannot be read', async () => {
    useSessionStore.getState().signIn('jwt-1');
    const mock = createStorefrontMockFetch();
    let failOlder = false;
    const fetchImpl = (url, init) => {
      const small = String(url).replace('limit=100', 'limit=1');
      if (failOlder && small.includes('cursor=')) return Promise.resolve(new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'INTERNAL', message: 'x' }] }), { status: 500, headers: { 'Content-Type': 'application/json' } }));
      return mock(small, init);
    };
    const api = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl });
    const { result } = renderHook(() => useOrderChat('order_mock_paid'), { wrapper: wrapperFor(api) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(() => result.current.start());
    await waitFor(() => expect(result.current.conversation).not.toBeNull());
    await act(() => result.current.send('Một'));
    await waitFor(() => expect(result.current.hasOlder).toBe(true));
    failOlder = true;
    await act(() => result.current.loadOlder().catch(() => {}));
    await waitFor(() => expect(result.current.olderProblem).toBe('failed'));
    expect(result.current.messages).toHaveLength(1);
    expect(result.current.hasOlder).toBe(true);
  });

  it('refuses a send on a closed order and past the rate limit, with the backend reasons', async () => {
    useSessionStore.getState().signIn('jwt-1');
    const closed = renderHook(() => useOrderChat(MOCK_CHAT_CLOSED_ORDER), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(closed.result.current.isLoading).toBe(false));
    await act(() => closed.result.current.start());
    await waitFor(() => expect(closed.result.current.conversation).not.toBeNull());
    await act(() => closed.result.current.send('Xin chào').catch(() => {}));
    await waitFor(() => expect(closed.result.current.sendProblem).toBe('closed'));
    const busy = renderHook(() => useOrderChat('order_mock_paid'), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(busy.result.current.isLoading).toBe(false));
    await act(() => busy.result.current.start());
    await waitFor(() => expect(busy.result.current.conversation).not.toBeNull());
    for (let i = 0; i < MOCK_CHAT_RATE_LIMIT; i += 1) await act(() => busy.result.current.send(`Tin ${i}`).catch(() => {}));
    await waitFor(() => expect(busy.result.current.sendProblem).toBe('tooFast'));
  });

  it('an order past its purge window cannot be opened', async () => {
    useSessionStore.getState().signIn('jwt-1');
    const { result } = renderHook(() => useOrderChat(MOCK_CHAT_PURGED_ORDER), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(() => result.current.start().catch(() => {}));
    await waitFor(() => expect(result.current.startProblem).toBe('ended'));
  });
});
