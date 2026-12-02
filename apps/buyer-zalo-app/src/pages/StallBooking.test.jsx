import { createQueryClient, createStorefrontApiClient, toClusterSummary, useCartStore, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Slot picker on the stall page (E05-T02; ADR-017 D2–D4, D9, D12; ADR-019) against the PROVISIONAL mock of the R35 lookup, at 12:30 market time
// (the lunch stall is selling). The cart mock holds the slot (backend E07-T25 shape).
const SIGN_IN_HREF = '/zapps/42/sign-in?returnTo=%2Fstalls%2Fstl_mock_lunch';
const zalo = { getAccessToken: async () => 'zat_lan', getPhoneToken: async () => 'pht_900000123', saveImage: async () => {}, openChat: vi.fn(async () => {}) };
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const failure = (status, reason, code = 'DOMAIN_CONFLICT') => new Response(JSON.stringify({ data: null, meta: null, errors: [{ code, message: 'x', reason }] }), { status, headers: { 'Content-Type': 'application/json' } });

function renderStall({ intercept } = {}) {
  const mock = createStorefrontMockFetch();
  const fetchImpl = vi.fn(async (url, init) => (await intercept?.(new URL(String(url), 'http://x'), init)) ?? mock(url, init));
  const router = createMemoryRouter(routes, { initialEntries: ['/zapps/42/stalls/stl_mock_lunch'], basename: '/zapps/42' });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zalo} />);
  const calls = (suffix) => fetchImpl.mock.calls.map(([url, init]) => ({ url: new URL(String(url), 'http://x'), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(init.body) : null })).filter((c) => c.url.pathname.endsWith(suffix));
  return { ...view, router, calls };
}
const signIn = () => {
  useSessionStore.getState().signIn('id-token-1');
  useSessionStore.getState().setCustomerId('cus_1');
};
const courtButton = () => screen.findByRole('button', { name: 'Chọn giờ Sân cầu lông' });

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

describe('Mini App slot picker (E05-T02)', () => {
  it('shows "Chọn giờ" on the bookable variant only, found by one lookup of the menu', async () => {
    const { calls } = renderStall();
    await courtButton();
    expect(screen.queryByRole('button', { name: 'Thêm Sân cầu lông vào giỏ' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' })).toBeTruthy();
    await waitFor(() => expect(calls('/booking/variants/resources')).toHaveLength(1));
    const lookup = calls('/booking/variants/resources')[0].url;
    expect(lookup.searchParams.get('variantIds').split(',')).toContain('var_mock_court_hour');
    expect(lookup.searchParams.get('channelId')).toBe('sc_mock_ehome3');
  });

  it('holds the slot for a signed-in buyer: availability of the cluster, then the add-line with the slotId and no price', async () => {
    signIn();
    const user = userEvent.setup();
    const { calls, container } = renderStall();
    await user.click(await courtButton());
    const dialog = await screen.findByRole('dialog', { name: 'Chọn giờ' });
    const radio = await within(dialog).findByRole('radio', { name: /13:00–14:00, còn 3 chỗ/ });
    expect(within(dialog).getByRole('radio', { name: /14:00–15:00, hết chỗ/ }).disabled).toBe(true);
    const availability = calls('/booking/resources/res_mock_court/availability')[0].url;
    expect(availability.searchParams.get('channelId')).toBe('sc_mock_ehome3');
    expect(availability.searchParams.get('regionId')).toBe('reg_mock_vn');
    expect(await axeViolations(container)).toEqual([]);
    await user.click(radio);
    await user.click(within(dialog).getByRole('button', { name: 'Tăng số lượng' }));
    await user.click(within(dialog).getByRole('button', { name: 'Giữ chỗ' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Chọn giờ' })).toBeNull());
    const add = calls('/line-items').find((c) => c.method === 'POST');
    expect(add.body).toEqual({ variantId: 'var_mock_court_hour', quantity: 2, slotId: 'slot_mock_0' });
    expect(await screen.findByText(/Đã thêm Sân cầu lông vào giỏ/)).toBeTruthy();
  });

  it('asks a signed-out buyer to sign in first: slots visible, no confirm button, no cart call', async () => {
    const user = userEvent.setup();
    const { calls } = renderStall();
    await user.click(await courtButton());
    const dialog = await screen.findByRole('dialog', { name: 'Chọn giờ' });
    await within(dialog).findByRole('radio', { name: /13:00–14:00/ });
    expect(within(dialog).queryByRole('button', { name: 'Giữ chỗ' })).toBeNull();
    expect(within(dialog).getByRole('link', { name: 'Đăng nhập để giữ chỗ' }).getAttribute('href')).toBe(SIGN_IN_HREF);
    expect(calls('/line-items')).toHaveLength(0);
  });

  it('a full slot refused at the hold: says so, keeps the picker open and reads the availability again', async () => {
    signIn();
    const user = userEvent.setup();
    const { calls } = renderStall({ intercept: (url, init) => (url.pathname.endsWith('/line-items') && init.method === 'POST' ? failure(409, 'slotFull') : null) });
    await user.click(await courtButton());
    const dialog = await screen.findByRole('dialog', { name: 'Chọn giờ' });
    await user.click(await within(dialog).findByRole('radio', { name: /13:00–14:00/ }));
    const before = calls('/availability').length;
    await user.click(within(dialog).getByRole('button', { name: 'Giữ chỗ' }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe('Giờ này đã hết chỗ, vui lòng chọn giờ khác.');
    await waitFor(() => expect(calls('/availability').length).toBeGreaterThan(before));
    expect(screen.getByRole('dialog', { name: 'Chọn giờ' })).toBeTruthy();
    expect(screen.queryByText(/Đã thêm Sân cầu lông/)).toBeNull();
  });

  it('a region the service does not cover: no slots and the reason worded', async () => {
    signIn();
    const user = userEvent.setup();
    renderStall({ intercept: (url) => (url.pathname.endsWith('/availability') ? failure(422, 'regionNotServed', 'UNPROCESSABLE_ENTITY') : null) });
    await user.click(await courtButton());
    const dialog = await screen.findByRole('dialog', { name: 'Chọn giờ' });
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Dịch vụ này chưa phục vụ khu vực của bạn.');
    expect(within(dialog).queryByRole('radio')).toBeNull();
  });

  it('closes with "Đóng" and the focus returns to the button', async () => {
    const user = userEvent.setup();
    renderStall();
    const button = await courtButton();
    await user.click(button);
    await user.click(await screen.findByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog', { name: 'Chọn giờ' })).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('a failed lookup leaves the menu ordinary and warns, without blocking it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    renderStall({ intercept: (url) => (url.pathname.endsWith('/booking/variants/resources') ? new Response('{}', { status: 500 }) : null) });
    expect(await screen.findByRole('button', { name: 'Thêm Sân cầu lông vào giỏ' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Chọn giờ/ })).toBeNull();
    await waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining('The booking lookup failed')));
  });
});
