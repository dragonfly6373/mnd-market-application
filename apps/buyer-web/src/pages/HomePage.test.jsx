import { createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Home discovery (E02-T02) against the provisional mock, at a fixed market time. The cluster-wide list
// shows only the stalls open at that time (backend ADR-051 D3): at 07:30 only Bếp Cô Ba (5 dishes).
const MORNING = new Date('2026-11-23T07:30:00+07:00');
const AFTERNOON = new Date('2026-11-23T17:00:00+07:00');

function renderHome(path = '/', { fetchImpl = vi.fn(createStorefrontMockFetch()) } = {}) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />,
  );
  const listingCalls = () => fetchImpl.mock.calls.map(([url]) => new URL(String(url), 'http://x')).filter((u) => u.pathname.endsWith('/listings'));
  return { ...view, router, fetchImpl, listingCalls };
}

const titles = () => within(screen.getByRole('list', { name: 'Món ăn' })).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
const pressed = (groupName) => within(screen.getByRole('group', { name: groupName })).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(MORNING);
  localStorage.clear();
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

afterEach(() => vi.useRealTimers());

describe('buyer-web home discovery', () => {
  it('opens with the time slot heading and its default chip, in one listings request at the market time', async () => {
    const { container, listingCalls, router } = renderHome();
    expect(await screen.findByRole('heading', { level: 2, name: 'Bữa sáng và cà phê' })).toBeTruthy();
    await waitFor(() => expect(titles()).toEqual(['Xôi gà xé', 'Bánh mì ốp la']));
    expect(pressed('Danh mục món')).toEqual(['Ăn sáng']);
    expect(pressed('Cách nhận món')).toEqual(['Tất cả']);
    expect(listingCalls()).toHaveLength(1);
    expect(Object.fromEntries(listingCalls()[0].searchParams)).toEqual({ categoryId: 'cat_mock_breakfast', at: '07:30', fulfillment: 'ALL', page: '0', limit: '20' });
    expect(router.state.location.search).toBe('');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('puts each filter in the URL and sends one request per change', async () => {
    const user = userEvent.setup();
    const { router, listingCalls } = renderHome();
    await waitFor(() => expect(titles()).toHaveLength(2));

    await user.click(screen.getByRole('button', { name: 'Cà phê' }));
    await waitFor(() => expect(titles()).toEqual(['Bạc xỉu', 'Cà phê sữa đá']));
    expect(router.state.location.search).toBe('?category=cat_mock_coffee');

    await user.click(screen.getByRole('button', { name: 'Giao tận nơi' }));
    await waitFor(() => expect(router.state.location.search).toBe('?category=cat_mock_coffee&fulfillment=delivery'));
    await waitFor(() => expect(listingCalls()).toHaveLength(3));
    expect(listingCalls()[2].searchParams.get('fulfillment')).toBe('SELF_DELIVERY');

    await user.click(within(screen.getByRole('group', { name: 'Danh mục món' })).getByRole('button', { name: 'Tất cả' }));
    await waitFor(() => expect(router.state.location.search).toBe('?category=all&fulfillment=delivery'));
    await waitFor(() => expect(listingCalls()).toHaveLength(4));
    expect(listingCalls()[3].searchParams.has('categoryId')).toBe(false);
  });

  it('commits the search once after a pause, not per keystroke, and loads more pages at the same time', async () => {
    // At 17:00 two stalls are open: 22 dishes, so a second page.
    vi.setSystemTime(AFTERNOON);
    const user = userEvent.setup();
    const { router, listingCalls } = renderHome('/?category=all');
    await waitFor(() => expect(titles()).toHaveLength(20));
    expect(screen.getByRole('status', { name: '' }).textContent).toBe('Đang hiện 20 món, còn thêm');

    // Time moves on before the next page; the list keeps the time it was asked for.
    vi.setSystemTime(new Date('2026-11-23T17:22:00+07:00'));
    await user.click(screen.getByRole('button', { name: 'Xem thêm' }));
    await waitFor(() => expect(titles()).toHaveLength(22));
    expect(listingCalls().map((u) => [u.searchParams.get('page'), u.searchParams.get('at')])).toEqual([['0', '17:00'], ['1', '17:00']]);
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).toBeNull();

    await user.type(screen.getByRole('searchbox', { name: 'Tìm món hoặc gian hàng' }), 'suong sao');
    await waitFor(() => expect(router.state.location.search).toBe('?category=all&q=suong+sao'));
    await waitFor(() => expect(titles()).toEqual(['Sương sáo hạt é']));
    expect(listingCalls().filter((u) => u.searchParams.has('q')).map((u) => u.searchParams.get('q'))).toEqual(['suong sao']);
  });

  it('explains an empty search and clears every filter', async () => {
    const user = userEvent.setup();
    const { router } = renderHome('/?q=khong+co+mon+nay&fulfillment=pickup');
    expect(await screen.findByText('Không tìm thấy món phù hợp')).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: 'Tìm món hoặc gian hàng' }).value).toBe('khong co mon nay');
    await user.click(screen.getByRole('button', { name: 'Xoá bộ lọc' }));
    await waitFor(() => expect(router.state.location.search).toBe('?category=all'));
    expect(screen.getByRole('searchbox', { name: 'Tìm món hoặc gian hàng' }).value).toBe('');
    await waitFor(() => expect(titles()).toHaveLength(5));
  });

  it('keeps the category row while the categories load, and drops it for a cluster without categories (E02-T20)', async () => {
    const mock = createStorefrontMockFetch();
    let release;
    const held = new Promise((resolve) => (release = resolve));
    const fetchImpl = vi.fn(async (url, init) => {
      if (new URL(String(url), 'http://x').pathname !== '/api/categories') return mock(url, init);
      await held;
      return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const { container, listingCalls } = renderHome('/', { fetchImpl });
    expect(await screen.findByRole('group', { name: 'Cách nhận món' })).toBeTruthy();
    expect(container.querySelectorAll('.chip--placeholder')).toHaveLength(3);
    expect(screen.queryByRole('group', { name: 'Danh mục món' })).toBeNull();
    expect(listingCalls()).toHaveLength(0);

    release();
    await waitFor(() => expect(titles()).toHaveLength(5));
    expect(container.querySelector('.chip-group--scroll')).toBeNull();
    expect(listingCalls().every((u) => !u.searchParams.has('categoryId'))).toBe(true);
  });

  it('falls back to all categories when the categories cannot load, and shows an offline error with a retry', async () => {
    const mock = createStorefrontMockFetch();
    let offline = true;
    const fetchImpl = vi.fn(async (url, init) => {
      const path = new URL(String(url), 'http://x').pathname;
      if (path === '/api/categories') return new Response('{}', { status: 500 });
      if (offline && path.endsWith('/listings')) throw new TypeError('Failed to fetch');
      return mock(url, init);
    });
    const user = userEvent.setup();
    const { listingCalls } = renderHome('/', { fetchImpl });
    expect(await screen.findByText('Không có kết nối mạng', {}, { timeout: 3000 })).toBeTruthy();
    expect(listingCalls().every((u) => !u.searchParams.has('categoryId'))).toBe(true);
    expect(screen.queryByRole('group', { name: 'Danh mục món' })).toBeNull();
    offline = false;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(titles()).toHaveLength(5));
  });
});
