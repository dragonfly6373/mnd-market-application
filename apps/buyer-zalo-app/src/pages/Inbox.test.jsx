import { createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// The inbox (E08-T05; ADR-025 D7; user decision 2026-12-03 (decision 24), M6, M7) against the mock of the built
// backend ADR-085 routes: 25 messages, 17 unread, promotions off.
const zalo = { getAccessToken: async () => 'zat_lan', getPhoneToken: async () => 'pht_900000123', saveImage: async () => {}, openChat: vi.fn(async () => {}) };

function renderAt(path = '/inbox') {
  const calls = [];
  const mock = createStorefrontMockFetch();
  const fetchImpl = vi.fn(async (url, init) => {
    calls.push(`${init?.method ?? 'GET'} ${new URL(String(url), 'http://x').pathname.replace(/^\/api/, '')}`);
    return mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [`/zapps/42${path}`], basename: '/zapps/42' });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zalo} />);
  return { ...view, router, calls };
}

beforeEach(() => {
  localStorage.clear();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

describe('buyer-zalo-app inbox (E08-T05)', () => {
  it('asks a signed-out buyer to sign in and reads nothing', async () => {
    const { calls } = renderAt();
    expect((await screen.findAllByRole('link', { name: /Đăng nhập/ })).length).toBeGreaterThan(0);
    expect(calls.filter((c) => c.includes('/me/notifications'))).toEqual([]);
  });

  it('lists the messages, loads more, marks one and all read, and counts unread in the account menu', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    const { container } = renderAt();
    expect(await screen.findByText('Bạn có 17 thông báo chưa đọc')).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Thông báo' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(20);
    expect(await screen.findByRole('link', { name: /^Hộp thư\s?17\s?chưa đọc$/ })).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Xem thêm' }));
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Thông báo' })).getAllByRole('listitem')).toHaveLength(25));
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).toBeNull();

    await user.click(screen.getAllByRole('button', { name: /^Đánh dấu đã đọc:/ })[0]);
    expect(await screen.findByText('Bạn có 16 thông báo chưa đọc')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }));
    expect(await screen.findByText('Bạn đã đọc hết thông báo')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Hộp thư' })).toBeTruthy();
  });

  it('following a message opens its page and marks it read', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    const { router, calls } = renderAt();
    await screen.findByText('Bạn có 17 thông báo chưa đọc');
    await user.click(within(screen.getByRole('list', { name: 'Thông báo' })).getAllByRole('link')[0]);
    await waitFor(() => expect(router.state.location.pathname).toBe('/zapps/42/orders'));
    expect(calls).toContain('POST /me/notifications/inb_mock_1/read');
  });

  it('the promotions opt-in is off by default and is saved when turned on', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    const { calls } = renderAt();
    const box = await screen.findByRole('checkbox', { name: 'Nhận thông báo khuyến mãi' });
    await waitFor(() => expect(box.disabled).toBe(false));
    expect(box.checked).toBe(false);
    await user.click(box);
    await waitFor(() => expect(box.checked).toBe(true));
    expect(calls).toContain('PUT /me/notification-preferences');
  });
});
