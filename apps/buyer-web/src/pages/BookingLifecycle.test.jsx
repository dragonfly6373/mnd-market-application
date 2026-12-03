import { createQueryClient, createStorefrontApiClient, toClusterSummary, useCartStore, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// The buyer's booking lifecycle (E07-T02..T05; ADR-023) on "Lịch đặt của tôi" and the slot picker, against the mock of the built R36 (backend ADR-082), at
// the market, in order. Policy values come from booking-policy.js (decided by user decision 2026-12-03).
const NOW = new Date('2026-11-23T05:30:00Z');
const SUPPORTED = true;
const failure = (status, reason) => new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'DOMAIN_CONFLICT', message: 'x', reason }] }), { status, headers: { 'Content-Type': 'application/json' } });

function renderAt(path, { intercept } = {}) {
  const mock = createStorefrontMockFetch();
  const fetchImpl = vi.fn(async (url, init) => (await intercept?.(new URL(String(url), 'http://x'), init)) ?? mock(url, init));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />);
  const calls = (suffix, method) => fetchImpl.mock.calls.map(([url, init]) => ({ url: new URL(String(url), 'http://x'), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(init.body) : null })).filter((c) => c.url.pathname.endsWith(suffix) && (!method || c.method === method));
  return { ...view, router, calls };
}
const rows = () => within(screen.getByRole('list', { name: 'Lịch đặt' })).getAllByRole('listitem');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  localStorage.clear();
  sessionStorage.clear();
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
  useSessionStore.getState().signIn('id-token-1');
  useSessionStore.getState().setCustomerId('cus_1');
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe(`booking lifecycle on my bookings (${SUPPORTED ? 'web' : 'mini app'})`, () => {
  it('cancels after a confirmation that states the cutoff and the refund, and shows the refund line', async () => {
    const user = userEvent.setup();
    const { calls, container } = renderAt('/bookings');
    await waitFor(() => expect(rows()).toHaveLength(13));
    expect(await axeViolations(container)).toEqual([]);
    await user.click(within(rows()[0]).getByRole('button', { name: /^Hủy lịch Sân cầu lông 1 giờ/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Hủy lịch này?' });
    expect(dialog.textContent).toMatch(/Bạn có thể hủy đến 06\/12, 10:30\./);
    expect(dialog.textContent).toContain('Gian hàng sẽ hoàn tiền cho bạn, không hoàn tự động.');
    // "Giữ lịch" is the safe action: nothing is sent.
    await user.click(within(dialog).getByRole('button', { name: 'Giữ lịch' }));
    expect(calls('/cancel')).toEqual([]);

    await user.click(within(rows()[0]).getByRole('button', { name: /^Hủy lịch Sân cầu lông 1 giờ/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Hủy lịch này?' })).getByRole('button', { name: 'Hủy lịch' }));
    expect(await screen.findByText('Đã hủy lịch.')).toBeTruthy();
    expect(calls('/cancel')).toHaveLength(1);
    expect(calls('/cancel')[0].method).toBe('POST');
    expect(calls('/cancel')[0].body).toEqual({});
    await waitFor(() => expect(rows()).toHaveLength(12));

    await user.click(screen.getByRole('button', { name: 'Đã qua' }));
    const canceled = rows().find((row) => row.textContent.includes('Bạn đã hủy lịch này.'));
    expect(canceled.textContent).toMatch(/Đã hủy/);
    expect(canceled.textContent).toMatch(/Chờ gian hàng hoàn tiền: .*150\.000/);
  });

  it('words a refusal by its reason and keeps the booking', async () => {
    const user = userEvent.setup();
    const { calls } = renderAt('/bookings', { intercept: (url, init) => (url.pathname.endsWith('/cancel') && init?.method === 'POST' ? failure(409, 'cutoffPassed') : null) });
    await waitFor(() => expect(rows()).toHaveLength(13));
    await user.click(within(rows()[0]).getByRole('button', { name: /^Hủy lịch / }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Hủy lịch này?' })).getByRole('button', { name: 'Hủy lịch' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Đã quá hạn, không thể thực hiện nữa.');
    expect(calls('/cancel')).toHaveLength(1);
    expect(rows()).toHaveLength(13);
  });

  it('shows no action on a backend that sends no offer (R36 not built)', async () => {
    renderAt('/bookings', {
      intercept: async (url, init) => {
        if (!url.pathname.endsWith('/booking/me/bookings')) return null;
        const body = await (await createStorefrontMockFetch()(url, init)).json();
        const strip = ({ cancel, reschedule, refund, canceledBy, ...row }) => row; // eslint-disable-line no-unused-vars
        return new Response(JSON.stringify({ ...body, data: body.data.map(strip) }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      },
    });
    await waitFor(() => expect(rows()).toHaveLength(13));
    expect(screen.queryByRole('button', { name: /^Hủy lịch / })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Đổi giờ / })).toBeNull();
  });

  it('reschedules through the slot picker: the booking\'s quantity, the current slot left out, only the slot ID sent', async () => {
    const user = userEvent.setup();
    const { calls, container } = renderAt('/bookings');
    await waitFor(() => expect(rows()).toHaveLength(13));
    expect(rows()[0].textContent).toContain('Còn 1 lượt đổi giờ.');
    await user.click(within(rows()[0]).getByRole('button', { name: /^Đổi giờ Sân cầu lông 1 giờ/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Đổi giờ' });
    await within(dialog).findByRole('radio', { name: /13:00–14:00, còn 3 chỗ/ });
    const radio = within(dialog).getByRole('radio', { name: /18:00–19:00, còn 2 chỗ/ });
    expect(within(dialog).queryByRole('button', { name: 'Tăng số lượng' })).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
    await user.click(radio);
    await user.click(within(dialog).getByRole('button', { name: 'Đổi sang giờ này' }));
    expect(await screen.findByText('Đã đổi giờ.')).toBeTruthy();
    expect(calls('/reschedule')).toHaveLength(1);
    expect(calls('/reschedule')[0].body).toEqual({ slotId: 'slot_mock_5' });
    // The booking moved to the evening and has no change left.
    await waitFor(() => expect(rows().some((row) => row.textContent.includes('Đã hết lượt đổi giờ.'))).toBe(true));
    const moved = rows().find((row) => row.textContent.includes('Đã hết lượt đổi giờ.'));
    expect(moved.textContent).toContain('18:00–19:00');
    expect(within(moved).queryByRole('button', { name: /^Đổi giờ / })).toBeNull();
    expect(within(moved).getByRole('button', { name: /^Hủy lịch / })).toBeTruthy();
  });

  it('words a slot refusal inside the picker and keeps it open', async () => {
    const user = userEvent.setup();
    renderAt('/bookings', { intercept: (url, init) => (url.pathname.endsWith('/reschedule') && init?.method === 'POST' ? failure(409, 'priceDiffers') : null) });
    await waitFor(() => expect(rows()).toHaveLength(13));
    await user.click(within(rows()[0]).getByRole('button', { name: /^Đổi giờ / }));
    const dialog = await screen.findByRole('dialog', { name: 'Đổi giờ' });
    await user.click(await within(dialog).findByRole('radio', { name: /13:00–14:00, còn 3 chỗ/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Đổi sang giờ này' }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe('Giờ này có giá khác, vui lòng chọn giờ cùng giá.');
  });

  it('saves reminder preferences: opt in with the default lead, then another lead', async () => {
    const user = userEvent.setup();
    const { calls } = renderAt('/bookings');
    const section = await screen.findByRole('region', { name: 'Nhắc lịch' });
    const toggle = within(section).getByRole('checkbox', { name: 'Nhắc tôi trước giờ hẹn' });
    expect(toggle.checked).toBe(false);
    await user.click(toggle);
    await waitFor(() => expect(calls('/reminder-preferences', 'PUT')).toHaveLength(1));
    expect(calls('/reminder-preferences', 'PUT')[0].body).toEqual({ enabled: true, leadMinutes: [120], channels: ['WEB_PUSH'] });
    await user.click(await within(section).findByRole('radio', { name: '30 phút' }));
    await waitFor(() => expect(calls('/reminder-preferences', 'PUT')).toHaveLength(2));
    expect(calls('/reminder-preferences', 'PUT')[1].body).toEqual({ enabled: true, leadMinutes: [30], channels: ['WEB_PUSH'] });
    expect(within(section).getByRole('radio', { name: '30 phút' }).checked).toBe(true);
  });
});
