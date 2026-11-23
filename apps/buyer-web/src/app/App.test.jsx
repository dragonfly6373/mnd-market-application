import { createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.jsx';
import { routes } from './routes.jsx';

const TEST_KEY = 'pk_test_storefront';
const EHOME3 = toClusterSummary(MOCK_CLUSTERS[0]);
const ALPHABETICAL = ['Cityland Park Hills', 'Ehome 3', 'Ehome 5', 'Sunview Town'];

function renderApp(path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const fetchImpl = vi.fn(createStorefrontMockFetch());
  const view = render(
    <App
      router={router}
      queryClient={createQueryClient({ queries: { retryDelay: 0 } })}
      apiClient={createStorefrontApiClient({ publishableKey: TEST_KEY, fetchImpl })}
    />,
  );
  return { ...view, router, fetchImpl };
}

const clusterNames = () =>
  within(screen.getByRole('list', { name: 'Danh sách chợ' }))
    .getAllByRole('button')
    .map((b) => b.querySelector('.cluster-option__name').textContent);

function stubGeolocation(getCurrentPosition) {
  Object.defineProperty(window.navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
}

beforeEach(() => {
  localStorage.clear();
  useClusterStore.setState(useClusterStore.getInitialState(), true);
});

afterEach(() => {
  delete window.navigator.geolocation;
});

describe('buyer-web shell', () => {
  it('opens the cluster picker when no cluster is selected, listing clusters by name (J1)', async () => {
    const { container, router } = renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Chọn chợ của bạn' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/clusters');
    await waitFor(() => expect(clusterNames()).toEqual(ALPHABETICAL));
    expect(screen.getByRole('banner').querySelector('.app-cluster')).toBeNull();
    await waitFor(() => expect(document.title).toBe('Chọn chợ · MND Market'));
    expect(await axeViolations(container)).toEqual([]);
  });

  it('stores the chosen cluster, opens home, and changes it from the header', async () => {
    const user = userEvent.setup();
    const { container, router } = renderApp('/');
    await screen.findByRole('list', { name: 'Danh sách chợ' });
    await user.click(screen.getByRole('button', { name: /^Ehome 3/ }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Ehome 3' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    expect(nav.querySelector('[aria-current="page"]').textContent).toBe('Trang chủ');
    // Persisted as cluster version 2: the four fields only, no key and no location.
    expect(JSON.parse(localStorage.getItem('mnd-market.cluster'))).toEqual({
      state: { cluster: { id: EHOME3.id, name: 'Ehome 3', salesChannelId: EHOME3.salesChannelId, regionId: EHOME3.regionId } },
      version: 2,
    });
    expect(await axeViolations(container)).toEqual([]);

    await user.click(screen.getByRole('link', { name: 'Chợ: Ehome 3. Đổi chợ' }));
    await screen.findByRole('heading', { level: 1, name: 'Chọn chợ của bạn' });
    await waitFor(() => expect(screen.getByRole('button', { name: /^Ehome 3/ }).getAttribute('aria-current')).toBe('true'));
  });

  it('lists the clusters covering the location, nearest first, only after the buyer asks', async () => {
    const getCurrentPosition = vi.fn((resolve) => resolve({ coords: { latitude: 10.74461234, longitude: 106.61398765 } }));
    stubGeolocation(getCurrentPosition);
    const user = userEvent.setup();
    const { fetchImpl } = renderApp('/clusters');
    await waitFor(() => expect(clusterNames()).toEqual(ALPHABETICAL));
    expect(getCurrentPosition).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Dùng vị trí của tôi' }));
    await waitFor(() => expect(clusterNames()).toEqual(['Ehome 3']));
    expect(screen.getByText('Các chợ phục vụ vị trí của bạn, gần nhất trước.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Ehome 3/ }).textContent).toMatch(/\d+ m$/);
    expect(fetchImpl.mock.calls.map(([url]) => String(url))).toContain('/api/local-market/clusters?lat=10.7446&lng=106.614');

    await user.click(screen.getByRole('button', { name: 'Xem tất cả chợ' }));
    await waitFor(() => expect(clusterNames()).toEqual(ALPHABETICAL));
    expect(JSON.stringify({ ...localStorage })).not.toContain('10.74');
  });

  it('keeps the list by name when the buyer refuses location', async () => {
    stubGeolocation((_resolve, reject) => reject({ code: 1 }));
    const user = userEvent.setup();
    renderApp('/clusters');
    await waitFor(() => expect(clusterNames()).toEqual(ALPHABETICAL));
    await user.click(screen.getByRole('button', { name: 'Dùng vị trí của tôi' }));
    expect(await screen.findByText('Bạn chưa cho phép dùng vị trí. Danh sách được xếp theo tên.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dùng vị trí của tôi' })).toBeNull();
    expect(clusterNames()).toEqual(ALPHABETICAL);
  });

  it('clears a stored cluster that the backend no longer returns, and explains it in the picker', async () => {
    useClusterStore.getState().selectCluster({ id: 'cl_gone', name: 'Khu cũ', salesChannelId: 'sc_gone', regionId: 'reg_vn' });
    const { router } = renderApp('/');
    expect(await screen.findByText('Chợ Khu cũ không còn hoạt động. Vui lòng chọn chợ khác.')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/clusters');
    expect(useClusterStore.getState().cluster).toBeNull();
  });

  it('shows the not-found page for an unknown path, with a way home', async () => {
    useClusterStore.getState().selectCluster(EHOME3);
    const { router, container } = renderApp('/does-not-exist');
    expect(await screen.findByRole('heading', { level: 1, name: 'Không tìm thấy trang' })).toBeTruthy();
    expect(screen.getByRole('navigation').querySelector('[aria-current="page"]')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);

    screen.getByRole('link', { name: 'Về trang chủ' }).click();
    expect(await screen.findByRole('heading', { level: 1, name: 'Ehome 3' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
  });

  it('offers a skip link to the main content', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('link', { name: 'Bỏ qua đến nội dung chính' }).getAttribute('href')).toBe('#main');
  });
});
