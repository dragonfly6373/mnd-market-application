import { createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// The account page and the wallet screen (E12-T02; ADR-034 D2) against the mock of `GET /me/wallet`.
const zalo = { getAccessToken: async () => 'zat_lan', getPhoneToken: async () => 'pht_900000123', saveImage: async () => {}, openChat: vi.fn(async () => {}) };

function renderAt(path = '/account', { walletBalance, failWallet = false, emptyHistory = false } = {}) {
  const calls = [];
  const mock = createStorefrontMockFetch({ walletBalance });
  const fetchImpl = vi.fn(async (url, init) => {
    const route = new URL(String(url), 'http://x').pathname.replace(/^\/api/, '');
    calls.push(`${init?.method ?? 'GET'} ${route}`);
    if (failWallet && route === '/me/wallet') return new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'INTERNAL_ERROR', message: 'x' }] }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    if (emptyHistory && route === '/me/wallet/transactions') return new Response(JSON.stringify({ data: [], meta: { total: 0, page: 0, limit: 20 }, errors: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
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

describe('zalo-app account and wallet (E12-T02)', () => {
  it('asks a signed-out buyer to sign in and reads no wallet', async () => {
    const { calls } = renderAt();
    expect(await screen.findByText('Đăng nhập để xem tài khoản')).toBeTruthy();
    expect(calls.filter((c) => c.includes('/me/wallet'))).toEqual([]);
  });

  it('shows the balance with a link to the wallet screen, which shows it again', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    const { container } = renderAt('/account', { walletBalance: 120000 });
    const entry = await screen.findByRole('region', { name: 'Ví của tôi' });
    expect(await within(entry).findByText(/120\.000/)).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    await user.click(within(entry).getByRole('link', { name: 'Xem ví' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Ví của tôi' })).toBeTruthy();
    expect(await screen.findByText('Có thể dùng khi thanh toán')).toBeTruthy();
    expect((await screen.findAllByText(/120\.000/)).length).toBeGreaterThan(0);
  });

  it('says so when the wallet is empty', async () => {
    useSessionStore.getState().signIn('id-token-1');
    renderAt('/account', { walletBalance: 0 });
    expect(await screen.findByText('Ví của bạn chưa có số dư.')).toBeTruthy();
  });

  it('keeps the entry and offers a retry when the balance cannot be read', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    const { calls } = renderAt('/account', { failWallet: true });
    const retry = await screen.findByRole('button', { name: 'Thử lại' }, { timeout: 4000 });
    expect(screen.getByRole('link', { name: 'Xem ví' })).toBeTruthy();
    const before = calls.filter((c) => c === 'GET /me/wallet').length;
    await user.click(retry);
    await waitFor(() => expect(calls.filter((c) => c === 'GET /me/wallet').length).toBeGreaterThan(before));
  });

  // E13-T04 (ADR-035 D4; store R44): the read-only history on the wallet screen.
  it('lists the wallet movements with signed amounts and an order link, and pages with "Xem thêm"', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    const { container, calls } = renderAt('/account/wallet');
    const history = await screen.findByRole('region', { name: 'Lịch sử ví' });
    const list = await within(history).findByRole('list', { name: 'Giao dịch ví' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(20);
    expect(within(list).getAllByText(/^\+[\d.]+\s₫$/).length).toBeGreaterThan(0);
    expect(within(list).getAllByText(/^-[\d.]+\s₫$/).length).toBeGreaterThan(0);
    expect(within(list).getAllByText('Hoàn tiền trả hàng').length).toBeGreaterThan(0);
    const link = within(list).getAllByRole('link', { name: /^Đơn hàng #\d+$/ })[0];
    expect(link.getAttribute('href')).toMatch(/\/orders\/order_mock_past_\d+$/);
    expect(await axeViolations(container)).toEqual([]);
    await user.click(within(history).getByRole('button', { name: 'Xem thêm' }));
    await waitFor(() => expect(within(history).getAllByRole('listitem')).toHaveLength(24));
    expect(within(history).queryByRole('button', { name: 'Xem thêm' })).toBeNull();
    expect(calls.filter((c) => c === 'GET /me/wallet/transactions')).toHaveLength(2);
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/Hoàn tiền|wtx_/);
  });

  it('says so when the wallet has no movements', async () => {
    useSessionStore.getState().signIn('id-token-1');
    renderAt('/account/wallet', { emptyHistory: true });
    expect(await screen.findByText('Ví chưa có giao dịch nào')).toBeTruthy();
  });

  it('reads no history for a signed-out buyer', async () => {
    const { calls } = renderAt('/account/wallet');
    expect(await screen.findByText('Đăng nhập để xem ví')).toBeTruthy();
    expect(calls.filter((c) => c.includes('/me/wallet'))).toEqual([]);
  });

  it('links the account page from the account menu', async () => {
    useSessionStore.getState().signIn('id-token-1');
    renderAt('/');
    expect((await screen.findAllByRole('link', { name: 'Tài khoản của tôi' })).length).toBeGreaterThan(0);
  });
});
