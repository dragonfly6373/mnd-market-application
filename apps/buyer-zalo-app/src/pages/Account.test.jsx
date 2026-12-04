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

function renderAt(path = '/account', { walletBalance, failWallet = false } = {}) {
  const calls = [];
  const mock = createStorefrontMockFetch({ walletBalance });
  const fetchImpl = vi.fn(async (url, init) => {
    const route = new URL(String(url), 'http://x').pathname.replace(/^\/api/, '');
    calls.push(`${init?.method ?? 'GET'} ${route}`);
    if (failWallet && route === '/me/wallet') return new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'INTERNAL_ERROR', message: 'x' }] }), { status: 500, headers: { 'Content-Type': 'application/json' } });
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

  it('links the account page from the account menu', async () => {
    useSessionStore.getState().signIn('id-token-1');
    renderAt('/');
    expect((await screen.findAllByRole('link', { name: 'Tài khoản của tôi' })).length).toBeGreaterThan(0);
  });
});
