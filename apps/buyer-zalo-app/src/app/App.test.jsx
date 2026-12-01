import { createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.jsx';
import { routes } from './routes.jsx';

const TEST_KEY = 'pk_test_storefront';
const EHOME3 = toClusterSummary(MOCK_CLUSTERS[0]);

function renderApp(path, basename = '/zapps/42') {
  const router = createMemoryRouter(routes, { initialEntries: [`${basename}${path}`], basename });
  const fetchImpl = vi.fn(createStorefrontMockFetch());
  const view = render(
    <App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: TEST_KEY, fetchImpl })} />,
  );
  return { ...view, router, fetchImpl };
}

const clusterNames = () =>
  within(screen.getByRole('list', { name: 'Danh sách chợ' }))
    .getAllByRole('button')
    .map((b) => b.querySelector('.cluster-option__name').textContent);

beforeEach(() => {
  localStorage.clear();
  useClusterStore.setState(useClusterStore.getInitialState(), true);
});

describe('buyer-zalo-app shell', () => {
  it('opens the picker under the Mini App basename, by name, with location offered but not asked (E02-T15)', async () => {
    const { container, router, fetchImpl } = renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Chọn chợ của bạn' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/zapps/42/clusters');
    await waitFor(() => expect(clusterNames()).toEqual(['Cityland Park Hills', 'Ehome 3', 'Ehome 5', 'Sunview Town']));
    expect(screen.getByRole('button', { name: 'Dùng vị trí của tôi' })).toBeTruthy();
    expect(fetchImpl.mock.calls.map(([url]) => String(url))).not.toContain('/api/local-market/clusters/nearby');
    // ADR-012 D1: under Zalo's own top bar, the account bar holds only the sign-in entry.
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Đăng nhập' })).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('stores the chosen cluster, opens home, and changes it from home', async () => {
    const user = userEvent.setup();
    const { container, router } = renderApp('/');
    await screen.findByRole('list', { name: 'Danh sách chợ' });
    await user.click(screen.getByRole('button', { name: /^Ehome 3/ }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Ehome 3' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/zapps/42');
    const current = screen.getByRole('navigation', { name: 'Điều hướng chính' }).querySelector('[aria-current="page"]');
    expect(current.getAttribute('href')).toBe('/zapps/42');
    expect(JSON.parse(localStorage.getItem('mnd-market.cluster')).state.cluster).toEqual({
      id: EHOME3.id,
      name: 'Ehome 3',
      salesChannelId: EHOME3.salesChannelId,
      regionId: EHOME3.regionId,
    });
    expect(await axeViolations(container)).toEqual([]);

    const change = screen.getByRole('link', { name: 'Đổi chợ' });
    expect(change.getAttribute('href')).toBe('/zapps/42/clusters');
    await user.click(change);
    await waitFor(() => expect(screen.getByRole('button', { name: /^Ehome 3/ }).getAttribute('aria-current')).toBe('true'));
  });

  it('puts the content before the navigation, so no skip link is needed', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    const main = screen.getByRole('main');
    const nav = screen.getByRole('navigation');
    expect(main.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('clears a stored cluster that the backend no longer returns, and explains it in the picker', async () => {
    useClusterStore.getState().selectCluster({ id: 'cl_gone', name: 'Khu cũ', salesChannelId: 'sc_gone', regionId: 'reg_vn' });
    renderApp('/');
    expect(await screen.findByText('Chợ Khu cũ không còn hoạt động. Vui lòng chọn chợ khác.')).toBeTruthy();
    expect(useClusterStore.getState().cluster).toBeNull();
  });

  it('shows the not-found page for an unknown path and links home within the basename', async () => {
    useClusterStore.getState().selectCluster(EHOME3);
    const { router, container } = renderApp('/does-not-exist');
    expect(await screen.findByRole('heading', { level: 1, name: 'Không tìm thấy trang' })).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    screen.getByRole('link', { name: 'Về trang chủ' }).click();
    expect(await screen.findByRole('heading', { level: 1, name: 'Ehome 3' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/zapps/42');
  });
});
