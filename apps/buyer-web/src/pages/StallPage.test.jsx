import { createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, MOCK_STALLS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Stall detail (E02-T03) against the provisional mock (E19-T04, R8), at 12:30 market time: the lunch stall
// is selling, the morning stall is not.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');

function renderAt(path, { fetchImpl = vi.fn(createStorefrontMockFetch()) } = {}) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = createQueryClient({ queries: { retryDelay: 0 } });
  const view = render(<App router={router} queryClient={queryClient} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />);
  const calls = (suffix) => fetchImpl.mock.calls.map(([url]) => new URL(String(url), 'http://x')).filter((u) => u.pathname.includes(suffix));
  return { ...view, router, queryClient, fetchImpl, calls };
}

const titles = () => within(screen.getByRole('list', { name: 'Món ăn' })).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(LUNCH);
  localStorage.clear();
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('buyer-web contact via Zalo (E02-T11; ADR-003 D6)', () => {
  const HINT = 'Liên hệ gian hàng qua Zalo trong ứng dụng MND Market trên Zalo';
  it('shows the hint for an opted-in stall, with no button, link, or ID', async () => {
    const { container } = renderAt('/stalls/stl_mock_evening');
    expect(await screen.findByText(HINT)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /zalo/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /zalo/i })).toBeNull();
    expect(container.innerHTML).not.toContain('zl_mock_8841027');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows no hint for a stall that has not opted in', async () => {
    renderAt('/stalls/stl_mock_lunch');
    expect(await screen.findByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeTruthy();
    expect(screen.queryByText(HINT)).toBeNull();
  });
});

describe('buyer-web stall detail', () => {
  it('opens from a listing card’s stall name and shows the profile and its products in one request', async () => {
    const user = userEvent.setup();
    const { container, router, calls } = renderAt('/');
    await waitFor(() => expect(titles()).toHaveLength(4));
    await user.click(screen.getAllByRole('link', { name: 'Cơm Nhà Lan' })[0]);

    expect(await screen.findByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/stalls/stl_mock_lunch');
    expect(screen.getByText('Block B, Kiot 03')).toBeTruthy();
    expect(screen.getByText('Hôm nay mở cửa 10:00 – 14:00')).toBeTruthy();
    expect(screen.getByText('Đang bán')).toBeTruthy();
    // ADR-008 D1 (E02-T16): the stall is in the selected cluster, so its name needs no request.
    expect(within(screen.getByRole('list', { name: 'Cách nhận món' })).getByText('Giao trong Ehome 3')).toBeTruthy();
    await waitFor(() => expect(titles()).toEqual(['Phở bò tái', 'Canh chua cá lóc', 'Cơm chiên dương châu', 'Cơm gà xối mỡ', 'Cơm tấm sườn bì chả', 'Sân cầu lông']));
    expect(document.title).toBe('Cơm Nhà Lan · MND Market');

    const stallListings = calls('/listings').filter((u) => u.searchParams.has('stallId'));
    expect(stallListings.map((u) => Object.fromEntries(u.searchParams))).toEqual([{ stallId: 'stl_mock_lunch', at: '12:30', fulfillment: 'ALL', page: '0', limit: '20' }]);
    expect(calls('/local-market/stalls/')).toHaveLength(1);
    // The one cluster read is the app shell's check of the selected cluster.
    expect(calls('/local-market/clusters/').filter((u) => !u.pathname.endsWith('/listings')).map((u) => u.pathname)).toEqual(['/api/local-market/clusters/cl_mock_ehome3']);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows a closed stall’s hours and menu, and says when ordering opens', async () => {
    const { container } = renderAt('/stalls/stl_mock_morning');
    expect(await screen.findByRole('heading', { level: 1, name: 'Bếp Cô Ba' })).toBeTruthy();
    expect(screen.getByText('Chưa mở bán')).toBeTruthy();
    expect(screen.getByText('Gian hàng chưa mở bán lúc này. Bạn có thể đặt món trong giờ mở cửa 05:30 – 10:30.')).toBeTruthy();
    await waitFor(() => expect(titles()).toHaveLength(5));
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows not found for an unknown stall, without a retry or a products request', async () => {
    const { calls } = renderAt('/stalls/stl_missing');
    expect(await screen.findByRole('heading', { level: 1, name: 'Không tìm thấy gian hàng' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Về trang chủ' }).getAttribute('href')).toBe('/');
    expect(calls('/local-market/stalls/')).toHaveLength(1);
    expect(calls('/listings')).toHaveLength(0);
    expect(document.title).toBe('Không tìm thấy gian hàng · MND Market');
  });

  it('shows an offline error with a retry, then the stall', async () => {
    const mock = createStorefrontMockFetch();
    let offline = true;
    const fetchImpl = vi.fn(async (url, init) => {
      if (offline) throw new TypeError('Failed to fetch');
      return mock(url, init);
    });
    const user = userEvent.setup();
    renderAt('/stalls/stl_mock_lunch', { fetchImpl });
    expect(await screen.findByText('Không có kết nối mạng', {}, { timeout: 3000 })).toBeTruthy();
    offline = false;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeTruthy();
  });

  it('names the stall’s own cluster, not the selected one, for its delivery area (ADR-008 D1)', async () => {
    // Ehome 3 is selected; Phở Đêm Tâm is in Sunview Town (a direct link).
    let release;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    const mock = createStorefrontMockFetch();
    const fetchImpl = vi.fn(async (url, init) => (String(url).includes('/clusters/cl_mock_sunview') && !String(url).includes('/listings') ? held.then(() => mock(url, init)) : mock(url, init)));
    const { calls } = renderAt('/stalls/stl_mock_sunview', { fetchImpl });
    expect(await screen.findByRole('heading', { level: 1, name: 'Phở Đêm Tâm' })).toBeTruthy();
    const modes = () => within(screen.getByRole('list', { name: 'Cách nhận món' })).getAllByRole('listitem').map((li) => li.textContent);
    // Until the name is known, the plain label.
    expect(modes()).toEqual(['Tự đến lấy', 'Giao tận nơi']);
    release();
    await waitFor(() => expect(modes()).toEqual(['Tự đến lấy', 'Giao trong Sunview Town']));
    expect(calls('/local-market/clusters/cl_mock_sunview').filter((u) => !u.pathname.endsWith('/listings'))).toHaveLength(1);
  });

  it('loads the products from the stall’s own cluster when opened from a link with no cluster selected', async () => {
    useClusterStore.setState(useClusterStore.getInitialState(), true);
    const { calls } = renderAt('/stalls/stl_mock_sunview');
    expect(await screen.findByRole('heading', { level: 1, name: 'Phở Đêm Tâm' })).toBeTruthy();
    await waitFor(() => expect(titles()).toEqual(['Bún bò Huế', 'Phở gà']));
    expect(calls('/listings')[0].pathname).toBe('/api/local-market/clusters/cl_mock_sunview/listings');
  });

  it('never renders, logs, or stores a phone or the stall’s Zalo user ID, and caches the ID only as the contact (ADR-001 D9, ADR-003 D6)', async () => {
    const PHONE = '0901234567';
    const zaloUserId = MOCK_STALLS.find((s) => s.id === 'stl_mock_evening').zaloUserId;
    const mock = createStorefrontMockFetch();
    // A response carrying more than the contract allows: the opted-in contact plus a phone.
    const fetchImpl = vi.fn(async (url, init) => {
      const response = await mock(url, init);
      if (!String(url).includes('/local-market/stalls/')) return response;
      const body = await response.json();
      body.data = { ...body.data, phone: PHONE, ownerPhone: `+84${PHONE.slice(1)}` };
      return new Response(JSON.stringify(body), { status: response.status, headers: { 'Content-Type': 'application/json' } });
    });
    const logged = [];
    for (const level of ['log', 'info', 'warn', 'error', 'debug']) vi.spyOn(console, level).mockImplementation((...args) => logged.push(args));

    const { queryClient, container } = renderAt('/stalls/stl_mock_evening', { fetchImpl });
    expect(await screen.findByRole('heading', { level: 1, name: 'Ăn Vặt Bé Na' })).toBeTruthy();
    await waitFor(() => expect(titles().length).toBeGreaterThan(0));

    const leaks = new RegExp([zaloUserId, PHONE, PHONE.slice(1)].join('|'));
    expect(container.innerHTML).not.toMatch(leaks);
    expect(document.title).not.toMatch(leaks);
    expect(JSON.stringify(logged)).not.toMatch(leaks);
    // ADR-003 D6: the ID may live in the query cache, as the profile's contact only (the Mini App needs it).
    const cached = queryClient.getQueryCache().getAll().map((q) => q.state.data);
    expect(cached.find((data) => data?.id === 'stl_mock_evening').contact).toEqual({ channel: 'zalo', zaloUserId });
    expect(JSON.stringify(cached).split(zaloUserId)).toHaveLength(2);
    expect(JSON.stringify(cached)).not.toMatch(new RegExp([PHONE, PHONE.slice(1)].join('|')));
    expect(JSON.stringify({ ...localStorage })).not.toMatch(leaks);
  });
});

describe('stall rating (E03-T02; ADR-015 D3)', () => {
  it('shows the store summary read with the profile’s storeId, as one spoken label', async () => {
    const { calls } = renderAt('/stalls/stl_mock_lunch');
    expect(await screen.findByRole('img', { name: '4,5 trên 5, 37 đánh giá' })).toBeTruthy();
    expect(calls('/rating-summary').map((u) => u.pathname)).toEqual(['/api/stores/st_mock_lunch/rating-summary']);
  });

  it('says there is no rating yet for a stall nobody rated', async () => {
    const { container } = renderAt('/stalls/stl_mock_morning');
    expect(await screen.findByRole('img', { name: 'Chưa có đánh giá' })).toBeTruthy();
    expect(container.querySelector('.stars')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('hides the block, and keeps the page, when the summary fails', async () => {
    const mock = createStorefrontMockFetch();
    const fetchImpl = vi.fn(async (url, init) => (String(url).includes('/rating-summary') ? new Response('{}', { status: 500, headers: { 'Content-Type': 'application/json' } }) : mock(url, init)));
    renderAt('/stalls/stl_mock_lunch', { fetchImpl });
    expect(await screen.findByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeTruthy();
    await waitFor(() => expect(fetchImpl.mock.calls.some(([url]) => String(url).includes('/rating-summary'))).toBe(true));
    expect(screen.queryByRole('img', { name: /đánh giá/ })).toBeNull();
  });
});

// E03-T05 (ADR-015 D7, D8): public reviews under a product card, helpful vote and report.
describe('product reviews on the stall page (E03-T05)', () => {
  beforeEach(() => useSessionStore.setState(useSessionStore.getInitialState(), true));
  const OPEN = { name: 'Xem đánh giá Cơm gà xối mỡ' };

  it('reads nothing until the panel is opened, then lists the review with its store reply; a signed-out buyer is asked to sign in', async () => {
    const user = userEvent.setup();
    const { container, calls } = renderAt('/stalls/stl_mock_lunch');
    await user.click(await screen.findByRole('button', OPEN));
    const list = await screen.findByRole('list', { name: 'Đánh giá Cơm gà xối mỡ' });
    expect(within(list).getByText('Món nóng, vừa miệng, giao nhanh. Sẽ ủng hộ tiếp.')).toBeTruthy();
    expect(within(list).getByText('Đã mua hàng')).toBeTruthy();
    expect(within(list).getByText('Cảm ơn bạn đã ủng hộ!')).toBeTruthy();
    expect(calls('/products/p_mock_07/reviews')).toHaveLength(1);
    expect(calls('/products/p_mock_07/rating-summary')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Báo cáo/ })).toBeNull();
    expect(screen.getByText(/để chọn hữu ích/).querySelector('a').getAttribute('href')).toBe('/sign-in?returnTo=%2Fstalls%2Fstl_mock_lunch');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('does not read any review before a panel is opened', async () => {
    const { calls } = renderAt('/stalls/stl_mock_lunch');
    await screen.findByRole('button', OPEN);
    expect(calls('/reviews')).toHaveLength(0);
    expect(calls('/rating-summary').filter((u) => u.pathname.includes('/products/'))).toHaveLength(0);
  });

  it('re-reads the list in the chosen sort order', async () => {
    const user = userEvent.setup();
    const { calls } = renderAt('/stalls/stl_mock_lunch');
    await user.click(await screen.findByRole('button', OPEN));
    await screen.findByRole('list', { name: 'Đánh giá Cơm gà xối mỡ' });
    await user.selectOptions(screen.getByLabelText('Sắp xếp'), 'highest');
    await waitFor(() => expect(calls('/products/p_mock_07/reviews').map((u) => u.searchParams.get('sort'))).toEqual(['newest', 'highest']));
  });

  it('signed in: marks a review helpful and takes it back; reports it with a reason', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    renderAt('/stalls/stl_mock_lunch');
    await user.click(await screen.findByRole('button', OPEN));
    const vote = await screen.findByRole('button', { name: 'Hữu ích (3)' });
    await user.click(vote);
    expect(await screen.findByRole('button', { name: 'Hữu ích (4)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hữu ích (4)' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Hữu ích (4)' }));
    expect(await screen.findByRole('button', { name: 'Hữu ích (3)' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Báo cáo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Báo cáo đánh giá' });
    await user.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }));
    expect(within(dialog).getByRole('alert').textContent).toBe('Vui lòng chọn lý do.');
    await user.click(within(dialog).getByRole('radio', { name: 'Spam hoặc quảng cáo' }));
    await user.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Đã báo cáo')).toBeTruthy();
  });
});
