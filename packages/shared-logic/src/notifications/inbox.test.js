// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { createStorefrontApiClient, ApiClientProvider } from '../api/storefront-api.js';
import { createQueryClient } from '../query/query-client.js';
import { createStorefrontMockFetch } from '../mocks/index.js';
import { useSessionStore } from '../stores/session-store.js';
import { fetchInboxPage, toInboxItem, toPromotionsOptedIn, useInbox, useInboxActions, useInboxUnreadCount, usePromotionsOptIn } from './inbox.js';

// ADR-025 D7 (user decision 2026-12-03 (decision 24), M6, M7); backend ADR-085.
const client = () => createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: createStorefrontMockFetch() });

function wrapperFor(apiClient) {
  const queryClient = createQueryClient({ queries: { retryDelay: 0 } });
  return ({ children }) => createElement(QueryClientProvider, { client: queryClient }, createElement(ApiClientProvider, { client: apiClient }, children));
}

beforeEach(() => {
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

describe('toInboxItem', () => {
  it('reads the Vietnamese text and keeps only paths the app opens', () => {
    const raw = { id: 'i1', event: 'delivered', title: { vi: ' Đơn hàng đã giao ', en: 'Delivered' }, body: { vi: 'Nội dung', en: 'x' }, data: { path: '/orders/ord_1' }, createdAt: '2026-12-03T01:00:00Z', readAt: null };
    expect(toInboxItem(raw)).toEqual({ id: 'i1', event: 'delivered', title: 'Đơn hàng đã giao', body: 'Nội dung', path: '/orders/ord_1', createdAt: '2026-12-03T01:00:00Z', readAt: null, read: false });
    expect(toInboxItem({ ...raw, readAt: '2026-12-03T02:00:00Z' }).read).toBe(true);
    // Built events (backend ADR-085, ADR-084): a seller message opens its order; an event the client does not know still shows its text.
    expect(toInboxItem({ ...raw, event: 'chat_message', data: { path: '/orders/ord_9' } })).toMatchObject({ event: 'chat_message', path: '/orders/ord_9' });
    expect(toInboxItem({ ...raw, event: 'payment_reminder' })).toMatchObject({ event: 'payment_reminder', path: '/orders/ord_1' });
    expect(toInboxItem({ ...raw, event: 'future_event', data: { path: '/elsewhere' } })).toMatchObject({ event: 'future_event', title: 'Đơn hàng đã giao', path: null });
    for (const path of ['//evil.test', 'https://evil.test/orders', '/admin', '/orders/../x', '', undefined]) expect(toInboxItem({ ...raw, data: { path } }).path).toBeNull();
    expect(toInboxItem({ ...raw, title: {} }).title).toBe('Thông báo mới');
    expect(toInboxItem({ title: { vi: 'x' } })).toBeNull();
  });
});

describe('toPromotionsOptedIn', () => {
  it('is opted in only for an explicit optedOut=false (no row means opted out)', () => {
    expect(toPromotionsOptedIn({ channels: [{ channel: 'promotions', optedOut: false }] })).toBe(true);
    expect(toPromotionsOptedIn({ channels: [{ channel: 'promotions', optedOut: true }] })).toBe(false);
    expect(toPromotionsOptedIn({ channels: [{ channel: 'web_push', optedOut: false }] })).toBe(false);
    expect(toPromotionsOptedIn(null)).toBe(false);
  });
});

describe('inbox reads', () => {
  it('pages with the cursor and carries the unread count', async () => {
    useSessionStore.getState().signIn('jwt-1');
    const api = client();
    const first = await fetchInboxPage(api, { limit: 20 });
    expect(first.items).toHaveLength(20);
    expect(first.nextCursor).toBe('20');
    expect(first.unreadCount).toBe(17);
    const second = await fetchInboxPage(api, { cursor: first.nextCursor });
    expect(second.items).toHaveLength(5);
    expect(second.nextCursor).toBeNull();
  });

  it('useInbox lists, loads more, and marking one or all read refreshes the count', async () => {
    useSessionStore.getState().signIn('jwt-1');
    const { result } = renderHook(() => ({ inbox: useInbox(), unread: useInboxUnreadCount(), actions: useInboxActions() }), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(result.current.inbox.items).toHaveLength(20));
    await waitFor(() => expect(result.current.unread).toBe(17));
    expect(result.current.inbox.hasMore).toBe(true);
    await act(() => result.current.inbox.onLoadMore());
    await waitFor(() => expect(result.current.inbox.items).toHaveLength(25));
    expect(result.current.inbox.hasMore).toBe(false);
    await act(() => result.current.actions.markRead('inb_mock_1'));
    await waitFor(() => expect(result.current.unread).toBe(16));
    await act(() => result.current.actions.markAllRead());
    await waitFor(() => expect(result.current.unread).toBe(0));
  });

  it('reads nothing while signed out', () => {
    const { result } = renderHook(() => ({ inbox: useInbox(), unread: useInboxUnreadCount() }), { wrapper: wrapperFor(client()) });
    expect(result.current.inbox.items).toBeUndefined();
    expect(result.current.unread).toBe(0);
  });
});

describe('usePromotionsOptIn', () => {
  it('is off until the buyer turns it on, and saves the choice', async () => {
    useSessionStore.getState().signIn('jwt-1');
    const { result } = renderHook(() => usePromotionsOptIn(), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.optedIn).toBe(false);
    await act(() => result.current.setOptedIn(true));
    await waitFor(() => expect(result.current.optedIn).toBe(true));
    await act(() => result.current.setOptedIn(false));
    await waitFor(() => expect(result.current.optedIn).toBe(false));
  });
});
