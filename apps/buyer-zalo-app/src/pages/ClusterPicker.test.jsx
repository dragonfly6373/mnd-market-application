import { createQueryClient, createStorefrontApiClient, useClusterStore } from '@mnd-market/shared-logic';
import { createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// The Mini App cluster picker nearest first from a Zalo location token (E02-T15; backend ADR-054), against the
// provisional mock of `POST /local-market/clusters/nearby`, with a fake Zalo binding.
const ACCESS = 'zat_mock_buyer';
const BY_NAME = ['Cityland Park Hills', 'Ehome 3', 'Ehome 5', 'Sunview Town'];
const PURPOSE = 'Chia sẻ vị trí để xem các chợ gần bạn trước. Vị trí chỉ dùng để sắp xếp danh sách, không được lưu lại.';

/** @param {Array<string|null|{ denied: true }|Error>} locations what each getLocationToken() call gives, in order */
function fakeZalo(...locations) {
  const queue = [...locations];
  return {
    getLocationToken: vi.fn(async () => {
      const next = queue.length > 1 ? queue.shift() : queue[0];
      if (next !== null && typeof next === 'object') throw next;
      return next;
    }),
    getAccessToken: vi.fn(async () => ACCESS),
    getPhoneToken: vi.fn(),
    saveImage: vi.fn(),
    openChat: vi.fn(),
  };
}

function renderPicker(zalo, { fetchImpl = vi.fn(createStorefrontMockFetch()) } = {}) {
  const router = createMemoryRouter(routes, { initialEntries: ['/zapps/42/clusters'], basename: '/zapps/42' });
  const queryClient = createQueryClient({ queries: { retryDelay: 0 } });
  const view = render(
    <App router={router} queryClient={queryClient} zalo={zalo} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />,
  );
  const nearbyCalls = () => fetchImpl.mock.calls.filter(([url]) => String(url).includes('/nearby'));
  return { ...view, router, queryClient, fetchImpl, nearbyCalls };
}

const clusterNames = () =>
  within(screen.getByRole('list', { name: 'Danh sách chợ' }))
    .getAllByRole('button')
    .map((b) => b.querySelector('.cluster-option__name').textContent);
const panelMessage = (container) => container.querySelector('.location-panel__message').textContent;

beforeEach(() => {
  localStorage.clear();
  useClusterStore.setState(useClusterStore.getInitialState(), true);
});

describe('buyer-zalo-app cluster picker, nearest first (E02-T15)', () => {
  it('explains the purpose and asks nothing of Zalo or the backend before the tap', async () => {
    const zalo = fakeZalo('zloc_mock_ehome3');
    const { container, nearbyCalls } = renderPicker(zalo);
    await waitFor(() => expect(clusterNames()).toEqual(BY_NAME));
    expect(screen.getByText(PURPOSE)).toBeTruthy();
    expect(zalo.getLocationToken).not.toHaveBeenCalled();
    expect(zalo.getAccessToken).not.toHaveBeenCalled();
    expect(nearbyCalls()).toEqual([]);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('after the tap, shows the covering clusters nearest first with no distance, then all of them by name again', async () => {
    const user = userEvent.setup();
    const zalo = fakeZalo('zloc_mock_ehome3');
    const { container, nearbyCalls, queryClient } = renderPicker(zalo);
    await waitFor(() => expect(clusterNames()).toEqual(BY_NAME));

    await user.click(screen.getByRole('button', { name: 'Dùng vị trí của tôi' }));
    await waitFor(() => expect(clusterNames()).toEqual(['Ehome 3']));
    expect(panelMessage(container)).toBe('Các chợ phục vụ vị trí của bạn, gần nhất trước.');
    expect(screen.queryByText(PURPOSE)).toBeNull();
    expect(container.querySelector('.cluster-option__distance')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);

    // The tokens: only in the one request's body; not in its URL, a query key, the mutation, or storage.
    const [[url, init]] = nearbyCalls();
    expect(String(url)).toBe('/api/local-market/clusters/nearby');
    expect(JSON.parse(init.body)).toEqual({ zaloAccessToken: ACCESS, zaloLocationToken: 'zloc_mock_ehome3' });
    const cached = JSON.stringify({
      queries: queryClient.getQueryCache().getAll().map((q) => q.queryKey),
      mutations: queryClient.getMutationCache().getAll().map((m) => m.state.variables ?? null),
      storage: { ...localStorage },
    });
    expect(cached).not.toMatch(/zloc_|zat_/);

    await user.click(screen.getByRole('button', { name: 'Xem tất cả chợ' }));
    await waitFor(() => expect(clusterNames()).toEqual(BY_NAME));
    expect(panelMessage(container)).toBe('');
    expect(screen.getByText(PURPOSE)).toBeTruthy();
  });

  it('stores a cluster chosen from the nearby list and opens home', async () => {
    const user = userEvent.setup();
    const { router } = renderPicker(fakeZalo('zloc_mock_ehome3'));
    await user.click(await screen.findByRole('button', { name: 'Dùng vị trí của tôi' }));
    await user.click(await screen.findByRole('button', { name: /^Ehome 3/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Ehome 3' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/zapps/42');
    expect(useClusterStore.getState().cluster).toMatchObject({ id: 'cl_mock_ehome3', salesChannelId: 'sc_mock_ehome3' });
  });

  it('a declined prompt keeps the list by name and offers no retry (Zalo remembers the answer)', async () => {
    const user = userEvent.setup();
    const zalo = fakeZalo({ denied: true });
    const { container, nearbyCalls } = renderPicker(zalo);
    await user.click(await screen.findByRole('button', { name: 'Dùng vị trí của tôi' }));
    await waitFor(() => expect(panelMessage(container)).toBe('Bạn chưa cho phép dùng vị trí. Danh sách được xếp theo tên.'));
    expect(clusterNames()).toEqual(BY_NAME);
    expect(container.querySelectorAll('.location-panel button')).toHaveLength(0);
    expect(zalo.getAccessToken).not.toHaveBeenCalled();
    expect(nearbyCalls()).toEqual([]);
  });

  it.each([
    ['a refused token (422)', 'zloc_mock_expired', 1],
    ['the service down (503)', 'zloc_mock_down', 1],
    ['no token from Zalo', null, 0],
    ['another Zalo error', new Error('Request limit exceeded'), 0],
  ])('%s: keeps the list by name, and a retry asks Zalo for a fresh token', async (_case, first, requests) => {
    const user = userEvent.setup();
    const zalo = fakeZalo(first, 'zloc_mock_ehome3');
    const { container, nearbyCalls } = renderPicker(zalo);
    await user.click(await screen.findByRole('button', { name: 'Dùng vị trí của tôi' }));
    await waitFor(() => expect(panelMessage(container)).toBe('Chưa lấy được vị trí lúc này. Danh sách được xếp theo tên.'));
    expect(clusterNames()).toEqual(BY_NAME);
    expect(nearbyCalls()).toHaveLength(requests);
    expect(screen.queryByRole('alert')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Thử lấy vị trí lại' }));
    await waitFor(() => expect(clusterNames()).toEqual(['Ehome 3']));
    expect(zalo.getLocationToken).toHaveBeenCalledTimes(2);
    expect(JSON.parse(nearbyCalls().at(-1)[1].body).zaloLocationToken).toBe('zloc_mock_ehome3');
  });

  it('offline: keeps the list by name', async () => {
    const user = userEvent.setup();
    const mockFetch = createStorefrontMockFetch();
    const fetchImpl = vi.fn((url, init) => (String(url).includes('/nearby') ? Promise.reject(new TypeError('Failed to fetch')) : mockFetch(url, init)));
    const { container } = renderPicker(fakeZalo('zloc_mock_ehome3'), { fetchImpl });
    await user.click(await screen.findByRole('button', { name: 'Dùng vị trí của tôi' }));
    await waitFor(() => expect(panelMessage(container)).toBe('Chưa lấy được vị trí lúc này. Danh sách được xếp theo tên.'));
    expect(clusterNames()).toEqual(BY_NAME);
  });

  it('no cluster covers the position: explains it and offers every cluster', async () => {
    const user = userEvent.setup();
    renderPicker(fakeZalo('zloc_mock_far'));
    await user.click(await screen.findByRole('button', { name: 'Dùng vị trí của tôi' }));
    expect(await screen.findByText('Chưa có chợ nào phục vụ vị trí của bạn')).toBeTruthy();
    // One in the empty state, one in the location panel.
    const showAll = screen.getAllByRole('button', { name: 'Xem tất cả chợ' });
    expect(showAll).toHaveLength(2);
    await user.click(showAll[0]);
    await waitFor(() => expect(clusterNames()).toEqual(BY_NAME));
  });
});
