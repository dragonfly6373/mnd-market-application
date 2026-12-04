import { createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// My bookings (E05-T05; Storefront SAD §4 J11; ADR-017 D8) against the booking mock (built E17-T10, E17-T13 shapes), in the Mini App under its basename.
const json = (data, status = 200, meta = null) => new Response(JSON.stringify({ data, meta, errors: status < 400 ? [] : [{ code: 'X', message: 'x' }] }), { status, headers: { 'Content-Type': 'application/json' } });
const zalo = { getAccessToken: async () => 'zat_lan', getPhoneToken: async () => 'pht_900000123', saveImage: async () => {}, openChat: vi.fn(async () => {}) };

/** `overrides` maps a path to a response maker; anything else goes to the mock backend. */
function renderAt(path, { overrides = {} } = {}) {
  const calls = [];
  const mock = createStorefrontMockFetch();
  const fetchImpl = vi.fn(async (url, init) => {
    const parsed = new URL(String(url), 'http://x');
    calls.push(`${parsed.pathname}${parsed.search}`);
    const override = overrides[parsed.pathname];
    return override ? override(parsed, init) : mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [`/zapps/42${path}`], basename: '/zapps/42' });
  const queryClient = createQueryClient({ queries: { retryDelay: 0 } });
  const view = render(<App router={router} queryClient={queryClient} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zalo} />);
  return { ...view, router, calls, queryClient };
}


const rows = () => within(screen.getByRole('list', { name: 'Lịch đặt' })).getAllByRole('listitem');
const NOW = new Date('2026-11-23T05:30:00Z');

beforeEach(() => {
  localStorage.clear();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
  useSessionStore.getState().signIn('ses_test');
  useSessionStore.getState().setCustomerId('cus_1');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Mini App my bookings (E05-T05)', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }));

  it('lists the upcoming bookings first, with the title, day, time, quantity, status and a link to the order', async () => {
    const { calls, container } = renderAt('/bookings');
    expect(await screen.findByRole('heading', { level: 1, name: 'Lịch đặt của tôi' })).toBeTruthy();
    await waitFor(() => expect(rows()).toHaveLength(13));
    expect(rows()[0].textContent).toMatch(/^Sân cầu lông 1 giờ.*06\/12\/2026.*12:30–13:30 · 1 chỗĐã xác nhận/);
    expect(within(rows()[0]).getByRole('link').getAttribute('href')).toMatch(/\/orders\/order_mock_past_1$/);
    // A booking whose resource has no live variant has a null title.
    expect(rows()[5].textContent).toContain('Đặt giờ');
    expect(calls.filter((c) => c.includes('/booking/me/bookings'))).toEqual(['/api/booking/me/bookings?page=0&limit=20']);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('"Đã qua" shows the rest, and "Xem thêm" reads the next page', async () => {
    const user = userEvent.setup();
    const { calls } = renderAt('/bookings');
    await waitFor(() => expect(rows()).toHaveLength(13));
    await user.click(screen.getByRole('button', { name: 'Đã qua' }));
    expect(screen.getByRole('button', { name: 'Đã qua' }).getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(rows()).toHaveLength(7));
    await user.click(screen.getByRole('button', { name: 'Xem thêm' }));
    await waitFor(() => expect(rows()).toHaveLength(13));
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).toBeNull();
    expect(calls).toContain('/api/booking/me/bookings?page=1&limit=20');
    expect(screen.getAllByText('Đã hủy').length).toBeGreaterThan(0);
  });

  it('a booking with an unknown status shows it as it came', async () => {
    const row = { instanceId: 'bk_x', orderId: null, slotId: 's', resourceId: 'r', startsAt: '2026-12-01T05:30:00Z', endsAt: '2026-12-01T06:30:00Z', quantity: 2, status: 'RESCHEDULED', title: null, storeId: null };
    renderAt('/bookings', { overrides: { '/api/booking/me/bookings': () => json([row], 200, { total: 1, page: 0, limit: 20 }) } });
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0].textContent).toContain('RESCHEDULED');
    expect(within(rows()[0]).queryByRole('link')).toBeNull();
  });

  it('an empty list says so, and a failing read offers a retry', async () => {
    const empty = renderAt('/bookings', { overrides: { '/api/booking/me/bookings': () => json([], 200, { total: 0, page: 0, limit: 20 }) } });
    expect(await screen.findByText('Bạn chưa có lịch đặt nào')).toBeTruthy();
    empty.unmount();
    renderAt('/bookings', { overrides: { '/api/booking/me/bookings': () => json(null, 500) } });
    expect(await screen.findByRole('button', { name: /Thử lại/ })).toBeTruthy();
  });

  it('signed out: asks to sign in and reads nothing', async () => {
    useSessionStore.setState(useSessionStore.getInitialState(), true);
    const { calls } = renderAt('/bookings');
    expect(await screen.findByText('Đăng nhập để xem lịch đặt')).toBeTruthy();
    expect(calls.some((c) => c.includes('/booking/'))).toBe(false);
  });
});

describe('my bookings ticket (E13-T08; store R47)', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }));

  it('opens the QR of a confirmed booking, draws the token and never prints or stores it', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} });
    const { container } = renderAt('/bookings');
    await screen.findByRole('list', { name: 'Lịch đặt' });
    const [open] = await screen.findAllByRole('button', { name: /^Xem vé / });
    await user.click(open);
    const qr = await screen.findByRole('img', { name: /^Mã QR vé vào cửa/ });
    expect(qr.querySelector('path').getAttribute('d').length).toBeGreaterThan(50);
    expect(container.textContent).not.toMatch(/tk_mock/);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/tk_mock/);
    expect(await axeViolations(container)).toEqual([]);
  });
});
