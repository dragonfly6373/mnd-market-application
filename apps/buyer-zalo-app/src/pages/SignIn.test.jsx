import { SessionStatus, ZALO_DEVICE_KEY, createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, MOCK_TAKEN_PHONE_TOKEN, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Sign-in inside Zalo (E02-T09, ADR-012) against the provisional `POST /auth/zalo-mini-app` mock, with a fake
// zmp-sdk binding. localStorage stands in for Zalo native storage (selectStorage's fallback).

/** The zmp-sdk binding: the Zalo user's access token, and a phone token when the buyer agrees. */
function zaloBinding({ user = 'lan', phoneToken = 'pht_900000123' } = {}) {
  return { getAccessToken: vi.fn(async () => `zat_${user}`), getPhoneToken: vi.fn(async () => phoneToken) };
}

function renderApp(path, zalo = zaloBinding()) {
  const router = createMemoryRouter(routes, { initialEntries: [`/zapps/42${path}`], basename: '/zapps/42' });
  const fetchImpl = vi.fn(createStorefrontMockFetch());
  const view = render(
    <App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zalo} />,
  );
  const signIns = () => fetchImpl.mock.calls.filter(([url]) => String(url).endsWith('/auth/zalo-mini-app')).map(([, init]) => JSON.parse(init.body));
  return { ...view, router, zalo, signIns, fetchImpl };
}

// The account bar; a page's own <header> inside <main> is not a banner in browsers, but is to Testing Library.
const banner = () => within(document.querySelector('.app-bar'));
const findBanner = async () => {
  await waitFor(() => expect(document.querySelector('.app-bar')).toBeTruthy());
  return banner();
};

beforeEach(() => {
  localStorage.clear();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

describe('buyer-zalo-app sign-in (ADR-012)', () => {
  it('signs in from the account bar, asks for the phone the first time, and comes back to the page', async () => {
    const user = userEvent.setup();
    const { container, router, zalo, signIns } = renderApp('/stalls/stl_mock_lunch');
    const entry = await (await findBanner()).findByRole('link', { name: 'Đăng nhập' });
    expect(entry.getAttribute('href')).toBe('/zapps/42/sign-in?returnTo=%2Fstalls%2Fstl_mock_lunch');
    await user.click(entry);

    expect(await screen.findByRole('heading', { level: 1, name: 'Đăng nhập' })).toBeTruthy();
    expect(screen.getByText('Lần đầu đăng nhập trên máy này, Zalo sẽ hỏi bạn có muốn chia sẻ số điện thoại không. Bạn có thể bỏ qua.')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Tiếp tục với Zalo' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/zapps/42/stalls/stl_mock_lunch'));
    expect(zalo.getPhoneToken).toHaveBeenCalledOnce();
    expect(signIns()).toEqual([{ accessToken: 'zat_lan', phoneToken: 'pht_900000123' }]);
    expect(await banner().findByText('Tài khoản')).toBeTruthy();
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.SIGNED_IN, customerId: 'cus_mock_1' });
    // On the device: the device token only (ADR-012 D3); no Zalo, phone, or session token anywhere in storage.
    expect(JSON.parse(localStorage.getItem(ZALO_DEVICE_KEY))).toEqual({ deviceToken: expect.stringMatching(/^dev_mock_/) });
    expect(Object.values(localStorage).join()).not.toMatch(/zat_|pht_|ses_mock/);
  });

  it('sign-out forgets the device, so the next sign-in asks for the phone again (ADR-012 D3)', async () => {
    const user = userEvent.setup();
    const { router, zalo } = renderApp('/sign-in?returnTo=%2Fcart');
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục với Zalo' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/zapps/42/cart'));
    await user.click(await banner().findByText('Tài khoản'));
    await user.click(banner().getByRole('button', { name: 'Đăng xuất' }));
    expect(useSessionStore.getState().status).toBe(SessionStatus.ANONYMOUS);
    await waitFor(() => expect(localStorage.getItem(ZALO_DEVICE_KEY)).toBeNull());
    expect(await banner().findByRole('link', { name: 'Đăng nhập' })).toBeTruthy();

    await user.click(banner().getByRole('link', { name: 'Đăng nhập' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục với Zalo' }));
    await waitFor(() => expect(zalo.getPhoneToken).toHaveBeenCalledTimes(2));
  });

  it('tells a buyer whose phone belongs to another account, and keeps them signed in', async () => {
    const user = userEvent.setup();
    const { container, router } = renderApp('/sign-in?returnTo=%2Fcart', zaloBinding({ phoneToken: MOCK_TAKEN_PHONE_TOKEN }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục với Zalo' }));
    expect(await screen.findByText('Số điện thoại đã gắn với tài khoản khác')).toBeTruthy();
    expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN);
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('link', { name: 'Tiếp tục' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/zapps/42/cart'));
  });

  it('a refused phone token: try again, or continue without sharing the phone', async () => {
    const user = userEvent.setup();
    const { router, signIns } = renderApp('/sign-in', zaloBinding({ phoneToken: 'pht_invalid' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục với Zalo' }));
    expect(await screen.findByText('Chưa xác nhận được số điện thoại')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Tiếp tục không chia sẻ số điện thoại' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/zapps/42'));
    expect(signIns().at(-1)).toEqual({ accessToken: 'zat_lan' });
  });

  it('explains outside Zalo and when Zalo does not answer', async () => {
    const user = userEvent.setup();
    renderApp('/sign-in', { getAccessToken: async () => '', getPhoneToken: async () => null });
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục với Zalo' }));
    expect(await screen.findByText('Chưa thể đăng nhập ở đây')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Về trang chủ' })).toBeTruthy();
  });

  it('says Zalo did not answer, with a retry', async () => {
    const user = userEvent.setup();
    renderApp('/sign-in', zaloBinding({ user: 'unreachable' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục với Zalo' }));
    expect(await screen.findByText('Zalo chưa phản hồi')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });

  it('renews an expired session silently, and shows the notice only when renewal needs the phone (ADR-012 D4)', async () => {
    const user = userEvent.setup();
    const { router, signIns } = renderApp('/sign-in?returnTo=%2Fcart');
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục với Zalo' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/zapps/42/cart'));

    // A 401 expired the session: the shell renews it with the kept device token, without any prompt.
    act(() => useSessionStore.getState().expireSession(useSessionStore.getState().accessToken));
    await waitFor(() => expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN));
    expect(signIns().at(-1)).toEqual({ accessToken: 'zat_lan', deviceToken: expect.stringMatching(/^dev_mock_/) });
    expect(screen.queryByText('Phiên đăng nhập đã hết hạn.')).toBeNull();

    // The device is no longer trusted: renewal would need the phone, so the session ends with a notice.
    localStorage.setItem(ZALO_DEVICE_KEY, JSON.stringify({ deviceToken: 'dev_revoked' }));
    act(() => useSessionStore.getState().expireSession(useSessionStore.getState().accessToken));
    expect(await screen.findByText('Phiên đăng nhập đã hết hạn.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Đăng nhập lại' }).getAttribute('href')).toBe('/zapps/42/sign-in?returnTo=%2Fcart');
  });
});
