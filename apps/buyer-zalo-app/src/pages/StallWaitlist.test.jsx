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
    await waitFor(() => expect(calls('/booking/slots/slot_mock_1/waitlist')).toHaveLength(1));
    expect(calls('/booking/slots/slot_mock_1/waitlist')[0].body).toEqual({ quantity: 1 });
    expect(await within(dialog).findByText('Đang chờ chỗ')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /Báo khi có chỗ/ })).toBeNull();
  });

  it('words a refusal by its reason', async () => {
    useSessionStore.getState().signIn('id-token-1');
    const user = userEvent.setup();
    renderStall({ intercept: (url, init) => (url.pathname.endsWith('/waitlist') && init?.method === 'POST' ? failure(409, 'slotNotFull') : null) });
    const dialog = await openPicker(user);
    await user.click(within(dialog).getByRole('button', { name: 'Báo khi có chỗ 14:00–15:00' }));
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
