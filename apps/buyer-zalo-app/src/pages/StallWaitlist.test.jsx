import { createQueryClient, createStorefrontApiClient, toClusterSummary, useCartStore, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// "Báo khi có chỗ" on a full slot of the stall's slot picker in the Mini App (E07-T04; ADR-023 D6) against the mock of the built R36 (backend ADR-082), at 12:30 market time.
const zalo = { getAccessToken: async () => 'zat_lan', getPhoneToken: async () => 'pht_900000123', saveImage: async () => {}, openChat: vi.fn(async () => {}) };
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const failure = (status, reason) => new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'DOMAIN_CONFLICT', message: 'x', reason }] }), { status, headers: { 'Content-Type': 'application/json' } });

function renderStall({ intercept } = {}) {
  const mock = createStorefrontMockFetch();
  const fetchImpl = vi.fn(async (url, init) => (await intercept?.(new URL(String(url), 'http://x'), init)) ?? mock(url, init));
  const router = createMemoryRouter(routes, { initialEntries: ['/zapps/42/stalls/stl_mock_lunch'], basename: '/zapps/42' });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zalo} />);
  const calls = (suffix) => fetchImpl.mock.calls.map(([url, init]) => ({ url: new URL(String(url), 'http://x'), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(init.body) : null })).filter((c) => c.url.pathname.endsWith(suffix));
  return { ...view, calls };
}
const openPicker = async (user) => {
  await user.click(await screen.findByRole('button', { name: 'Chọn giờ Sân cầu lông' }));
  const dialog = await screen.findByRole('dialog', { name: 'Chọn giờ' });
  await within(dialog).findByRole('radio', { name: /14:00–15:00, hết chỗ/ });
  return dialog;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(LUNCH);
  localStorage.clear();
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('slot waitlist', () => {
  it('lets a signed-in buyer join a full slot once; the radio stays disabled and the button becomes "Đang chờ chỗ"', async () => {
    useSessionStore.getState().signIn('ses_test');
    useSessionStore.getState().setCustomerId('cus_1');
    const user = userEvent.setup();
    const { calls, container } = renderStall();
    const dialog = await openPicker(user);
    expect(within(dialog).getByRole('radio', { name: /14:00–15:00, hết chỗ/ }).disabled).toBe(true);
    expect(await axeViolations(container)).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: 'Báo khi có chỗ 14:00–15:00' }));
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận chờ chỗ 14:00–15:00' }));
    await waitFor(() => expect(calls('/booking/slots/slot_mock_1/waitlist')).toHaveLength(1));
    expect(calls('/booking/slots/slot_mock_1/waitlist')[0].body).toEqual({ quantity: 1 });
    expect(await within(dialog).findByText('Đang chờ chỗ')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /Báo khi có chỗ/ })).toBeNull();
  });

  it('asks the group size first and joins with it (E13-T07)', async () => {
    useSessionStore.getState().signIn('id-token-1');
    useSessionStore.getState().setCustomerId('cus_1');
    const user = userEvent.setup();
    const { calls, container } = renderStall();
    const dialog = await openPicker(user);
    await user.click(within(dialog).getByRole('button', { name: 'Báo khi có chỗ 14:00–15:00' }));
    const group = within(dialog).getByRole('group', { name: 'Số người chờ chỗ 14:00–15:00' });
    expect(within(group).getByText('Số người trong nhóm')).toBeTruthy();
    expect(calls('/booking/slots/slot_mock_1/waitlist')).toHaveLength(0);
    expect(within(group).getByRole('button', { name: 'Giảm số người' }).disabled).toBe(true);
    await user.click(within(group).getByRole('button', { name: 'Tăng số người' }));
    await user.click(within(group).getByRole('button', { name: 'Tăng số người' }));
    expect(group.querySelector('output').textContent).toBe('3');
    expect(await axeViolations(container)).toEqual([]);
    await user.click(within(group).getByRole('button', { name: 'Xác nhận chờ chỗ 14:00–15:00' }));
    await waitFor(() => expect(calls('/booking/slots/slot_mock_1/waitlist')).toHaveLength(1));
    expect(calls('/booking/slots/slot_mock_1/waitlist')[0].body).toEqual({ quantity: 3 });
    expect(await within(dialog).findByText('Đang chờ chỗ')).toBeTruthy();
  });

  it('can go back from the group size without joining, and words a refused size (E13-T07)', async () => {
    useSessionStore.getState().signIn('id-token-1');
    const user = userEvent.setup();
    const { calls } = renderStall({ intercept: (url, init) => (url.pathname.endsWith('/waitlist') && init?.method === 'POST' ? failure(400, 'invalidQuantity') : null) });
    const dialog = await openPicker(user);
    await user.click(within(dialog).getByRole('button', { name: 'Báo khi có chỗ 14:00–15:00' }));
    await user.click(within(dialog).getByRole('button', { name: 'Quay lại' }));
    expect(within(dialog).queryByRole('group', { name: /Số người chờ chỗ/ })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Báo khi có chỗ 14:00–15:00' }));
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận chờ chỗ 14:00–15:00' }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe('Số người vượt quá sức chứa của giờ này. Hãy giảm số người rồi thử lại.');
    expect(calls('/booking/slots/slot_mock_1/waitlist')).toHaveLength(1);
    expect(within(dialog).getByRole('group', { name: 'Số người chờ chỗ 14:00–15:00' })).toBeTruthy();
  });

  it('words a refusal by its reason', async () => {
    useSessionStore.getState().signIn('id-token-1');
    const user = userEvent.setup();
    renderStall({ intercept: (url, init) => (url.pathname.endsWith('/waitlist') && init?.method === 'POST' ? failure(409, 'slotNotFull') : null) });
    const dialog = await openPicker(user);
    await user.click(within(dialog).getByRole('button', { name: 'Báo khi có chỗ 14:00–15:00' }));
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận chờ chỗ 14:00–15:00' }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe('Giờ này còn chỗ, bạn có thể đặt ngay.');
  });

  it('offers no waitlist to a signed-out buyer', async () => {
    const user = userEvent.setup();
    const { calls } = renderStall();
    const dialog = await openPicker(user);
    expect(within(dialog).queryByRole('button', { name: /Báo khi có chỗ/ })).toBeNull();
    expect(calls('/waitlist')).toEqual([]);
  });
});
