import { createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Storefront search in the Mini App (E10-T02, ADR-030) against the search mock (the built `GET /search`), at a fixed market time.
const MORNING = new Date('2026-11-23T07:30:00+07:00');

function renderAt(path, { search = true } = {}) {
  const fetchImpl = vi.fn(createStorefrontMockFetch({ search }));
  const router = createMemoryRouter(routes, { initialEntries: [`/zapps/42${path}`], basename: '/zapps/42' });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />);
  const searchCalls = () => fetchImpl.mock.calls.map(([url]) => new URL(String(url), 'http://x')).filter((u) => u.pathname.endsWith('/search'));
  return { ...view, router, searchCalls };
}
const cards = () => within(screen.getByRole('list', { name: 'Kết quả tìm kiếm' })).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(MORNING);
  localStorage.clear();
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});
afterEach(() => vi.useRealTimers());

describe('buyer-zalo-app search', () => {
  it('sends nothing while the buyer types in the home entry, and navigates to /search?q= on Enter', async () => {
    const user = userEvent.setup();
    const { router, searchCalls } = renderAt('/');
    const bar = await screen.findByRole('searchbox', { name: 'Tìm trong toàn chợ' });
    await user.type(bar, 'che');
    expect(searchCalls()).toHaveLength(0);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/zapps/42/search'));
    expect(router.state.location.search).toBe('?q=che');
    await waitFor(() => expect(cards().length).toBeGreaterThan(3));
    expect(screen.getAllByRole('searchbox')).toHaveLength(1);
  });

  it('reads the URL: results for the cluster channel, each with its stall link, and no accessibility violations', async () => {
    const { container, searchCalls } = renderAt('/search?q=CHE');
    await waitFor(() => expect(cards().length).toBeGreaterThan(3));
    expect(Object.fromEntries(searchCalls()[0].searchParams)).toEqual({ q: 'CHE', channelId: 'sc_mock_ehome3', page: '0', limit: '20' });
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Xem gian hàng' }).length).toBeGreaterThan(3));
    expect(screen.getAllByRole('link', { name: 'Xem gian hàng' })[0].getAttribute('href')).toMatch(/^\/zapps\/42\/stalls\/stl_mock_/);
    expect(screen.getByRole('searchbox', { name: 'Tìm trong toàn chợ' }).value).toBe('CHE');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('asks for two characters and sends nothing for one', async () => {
    const { searchCalls } = renderAt('/search?q=a');
    expect(await screen.findByText('Nhập ít nhất 2 ký tự để tìm kiếm.')).toBeTruthy();
    expect(searchCalls()).toHaveLength(0);
  });

  it('says there is no result for a word nothing matches', async () => {
    renderAt('/search?q=zzzzzz');
    expect(await screen.findByText('Không tìm thấy kết quả cho “zzzzzz”')).toBeTruthy();
  });

  it('shows "search unavailable" with a way home on 404 (the backend switch is off)', async () => {
    renderAt('/search?q=com', { search: false });
    expect(await screen.findByText('Tìm kiếm chưa khả dụng')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Về trang chủ' }).getAttribute('href')).toBe('/zapps/42');
  });

  it('pages through the URL: "Trang sau" puts page=2 in it, and a repaired page is read as 1', async () => {
    const user = userEvent.setup();
    const { router, searchCalls } = renderAt('/search?q=thu%20nghiem&page=abc');
    await waitFor(() => expect(cards()).toHaveLength(20));
    expect(screen.getByText('Trang 1 / 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Trang trước' }).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() => expect(router.state.location.search).toBe('?q=thu+nghiem&page=2'));
    await waitFor(() => expect(screen.getByText('Trang 2 / 3')).toBeTruthy());
    expect(searchCalls().map((u) => u.searchParams.get('page'))).toEqual(['0', '1']);
  });

  it('commits the typed text after a pause and returns to page 1', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    const { router } = renderAt('/search?q=an&page=2');
    const box = await screen.findByRole('searchbox', { name: 'Tìm trong toàn chợ' });
    await user.clear(box);
    await user.type(box, 'bun');
    await waitFor(() => expect(router.state.location.search).toBe('?q=bun'), { timeout: 2000 });
  });

  it('opens the cluster picker without a selected cluster', async () => {
    useClusterStore.setState(useClusterStore.getInitialState(), true);
    const { router } = renderAt('/search?q=com');
    await waitFor(() => expect(router.state.location.pathname).toBe('/zapps/42/clusters'));
  });
});
