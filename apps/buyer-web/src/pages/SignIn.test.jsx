import { SessionStatus, createQueryClient, createStorefrontApiClient, toClusterSummary, useCartStore, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';
import { UNAVAILABLE_SIGN_IN, takeCallbackUrl } from '../platform/oidc.js';

// Web sign-in (E02-T05, ADR-004) with a fake OIDC binding; /auth/login and /me/customer answered here, the
// other routes by the storefront mock.
const ID_TOKEN = 'eyJ.buyer-id-token.sig';
const LOGIN = { state: 'AUTHENTICATED', authIdentityId: 'aid_1', provider: 'oidc', challengeToken: null, sessionToken: null, sessionExpiresAt: null, deviceToken: 'dev_secret_1', phoneVerificationRequired: true };
const json = (data, status = 200) => new Response(JSON.stringify({ data, meta: null, errors: data === null ? [{ code: 'E', message: 'E' }] : [] }), { status, headers: { 'Content-Type': 'application/json' } });

function binding({ complete = () => Promise.resolve({ idToken: ID_TOKEN, returnTo: '/stalls/stl_mock_lunch' }) } = {}) {
  return { available: true, start: vi.fn(() => new Promise(() => {})), complete: vi.fn(complete), clearStale: vi.fn() };
}

function renderAt(path, { signIn = binding(), callbackUrl = null, login = () => json(LOGIN), customer = () => json({ id: 'cus_1', email: 'buyer@example.test' }, 201), cart = null } = {}) {
  const mock = createStorefrontMockFetch();
  const calls = [];
  const fetchImpl = vi.fn(async (url, init) => {
    const { pathname } = new URL(String(url), 'http://x');
    calls.push({ path: pathname, auth: init.headers.get('Authorization') });
    if (pathname === '/api/auth/login') return login();
    if (pathname === '/api/me/customer') return customer();
    if (cart && pathname === `/api/carts/${cart.id}`) return json(cart);
    return mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <App
      router={router}
      queryClient={createQueryClient({ queries: { retryDelay: 0 } })}
      apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })}
      signIn={signIn}
      callbackUrl={callbackUrl}
    />,
  );
  return { ...view, router, calls, signIn };
}

const CALLBACK = 'http://localhost/auth/callback?code=c0de&state=st4te';
const logged = [];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  logged.length = 0;
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) vi.spyOn(console, level).mockImplementation((...args) => logged.push(args));
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useCartStore.setState(useCartStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

afterEach(() => vi.restoreAllMocks());

const leaks = new RegExp([ID_TOKEN, 'dev_secret_1', 'buyer@example', 'c0de', 'st4te'].map((s) => s.replace(/\./g, '\\.')).join('|'));
const expectNoLeaks = (container) => {
  expect(container.innerHTML).not.toMatch(leaks);
  expect(JSON.stringify({ ...localStorage })).not.toMatch(leaks);
  expect(JSON.stringify({ ...sessionStorage })).not.toMatch(leaks);
  expect(JSON.stringify(logged)).not.toMatch(leaks);
};

describe('buyer-web sign-in entry', () => {
  it('links from the header with the current page, and the sign-in page starts the redirect with it', async () => {
    const user = userEvent.setup();
    const { router, signIn, container } = renderAt('/stalls/stl_mock_lunch');
    await screen.findByRole('heading', { level: 1, name: 'Cơm Nhà Lan' });
    await user.click(screen.getByRole('link', { name: 'Đăng nhập' }));
    const button = await screen.findByRole('button', { name: 'Tiếp tục với Google' });
    expect(router.state.location).toMatchObject({ pathname: '/sign-in', search: '?returnTo=%2Fstalls%2Fstl_mock_lunch' });
    await user.click(button);
    expect(signIn.start).toHaveBeenCalledWith('/stalls/stl_mock_lunch');
    expect(screen.getByRole('button', { name: 'Đang chuyển đến trang đăng nhập…' }).disabled).toBe(true);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('refuses a return path to another site', async () => {
    const user = userEvent.setup();
    const { signIn } = renderAt('/sign-in?returnTo=%2F%2Fevil.test%2Fx');
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục với Google' }));
    expect(signIn.start).toHaveBeenCalledWith('/');
  });

  it('explains when this environment has no sign-in, and the storefront still works', async () => {
    const { container } = renderAt('/sign-in', { signIn: UNAVAILABLE_SIGN_IN });
    expect(await screen.findByText('Chưa thể đăng nhập ở đây')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tiếp tục với Google' })).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('buyer-web sign-in callback (ADR-004 D3, D6)', () => {
  it('signs in, loads the customer, returns to the stall, and keeps nothing outside memory', async () => {
    const user = userEvent.setup();
    const { router, calls, container, signIn } = renderAt('/auth/callback', { callbackUrl: CALLBACK });
    expect(await screen.findByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/stalls/stl_mock_lunch');
    expect(signIn.complete).toHaveBeenCalledTimes(1);
    expect(signIn.complete).toHaveBeenCalledWith(CALLBACK);
    expect(calls.filter((c) => c.path === '/api/me/customer').map((c) => c.auth)).toEqual([`Bearer ${ID_TOKEN}`]);
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.SIGNED_IN, customerId: 'cus_1' });
    expect(screen.getByText('Tài khoản')).toBeTruthy();
    expectNoLeaks(container);

    await user.click(screen.getByText('Tài khoản'));
    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.ANONYMOUS, accessToken: null, customerId: null });
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toBeTruthy();
  });

  it('IAM switch ON (cutover Q3b): the IAM access token is the store-api bearer and /auth/login is never called', async () => {
    const IAM_TOKEN = 'eyJ.iam-access-token.sig';
    const iamBinding = { ...binding({ complete: () => Promise.resolve({ accessToken: IAM_TOKEN, returnTo: '/stalls/stl_mock_lunch' }) }), iamAccessToken: true };
    const { router, calls, container } = renderAt('/auth/callback', { callbackUrl: CALLBACK, signIn: iamBinding });
    expect(await screen.findByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/stalls/stl_mock_lunch');
    expect(calls.some((c) => c.path === '/api/auth/login')).toBe(false);
    expect(calls.filter((c) => c.path === '/api/me/customer').map((c) => c.auth)).toEqual([`Bearer ${IAM_TOKEN}`]);
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.SIGNED_IN, customerId: 'cus_1', accessToken: IAM_TOKEN });
    expect(container.innerHTML).not.toContain(IAM_TOKEN);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage, logged })).not.toContain(IAM_TOKEN);
  });

  it('IAM switch ON: a callback without an access token fails explained, with no session', async () => {
    renderAt('/auth/callback', { callbackUrl: CALLBACK, signIn: { ...binding({ complete: () => Promise.resolve({ returnTo: '/' }) }), iamAccessToken: true } });
    expect(await screen.findByText('Đăng nhập chưa hoàn tất')).toBeTruthy();
    expect(useSessionStore.getState().status).toBe(SessionStatus.ANONYMOUS);
  });

  it.each([
    ['DEVICE_VERIFICATION_PENDING', 'Tài khoản này cần xác minh thêm'],
    ['MFA_PENDING', 'Tài khoản này dùng xác thực hai lớp'],
  ])('explains %s and starts no session', async (state, title) => {
    const { container, calls } = renderAt('/auth/callback', { callbackUrl: CALLBACK, login: () => json({ ...LOGIN, state, challengeToken: 'challenge_secret' }) });
    expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Thử lại' }).getAttribute('href')).toBe('/sign-in?returnTo=%2Fstalls%2Fstl_mock_lunch');
    expect(useSessionStore.getState().status).toBe(SessionStatus.ANONYMOUS);
    expect(calls.some((c) => c.path === '/api/me/customer')).toBe(false);
    expect(container.innerHTML).not.toContain('challenge_secret');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('explains a refused account', async () => {
    renderAt('/auth/callback', { callbackUrl: CALLBACK, login: () => json(null, 401) });
    expect(await screen.findByText('Không thể đăng nhập bằng tài khoản này')).toBeTruthy();
  });

  it('explains a cancelled or missing redirect response', async () => {
    renderAt('/auth/callback', { callbackUrl: CALLBACK, signIn: binding({ complete: () => Promise.reject(new Error('access_denied')) }) });
    expect(await screen.findByText('Đăng nhập chưa hoàn tất')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Thử lại' }).getAttribute('href')).toBe('/sign-in');
  });

  it('keeps the session when the customer cannot load, and the retry finishes the sign-in', async () => {
    let fail = true;
    const user = userEvent.setup();
    const { router } = renderAt('/auth/callback', { callbackUrl: CALLBACK, customer: () => (fail ? json(null, 503) : json({ id: 'cus_2' })) });
    expect(await screen.findByText('Hệ thống đang bận', {}, { timeout: 3000 })).toBeTruthy();
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.SIGNED_IN, customerId: null });
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/stalls/stl_mock_lunch'));
    expect(useSessionStore.getState().customerId).toBe('cus_2');
  });
});

describe('buyer-web session expiry (ADR-004 D5)', () => {
  it('a 401 for the session shows a notice, signs out, and keeps the guest cart IDs', async () => {
    const user = userEvent.setup();
    useCartStore.getState().setCart('stl_mock_lunch', 'cart_guest_1', 'tok_guest_1');
    useSessionStore.getState().signIn('expired-token');
    const cart = { id: 'cart_guest_1', currencyCode: 'VND', completedAt: null, items: [{ id: 'l1', variantId: 'v1', title: 'Cơm', quantity: 2, unitPrice: 45000, currencyCode: 'VND' }], totals: { total: 90000, totalsComplete: true } };
    const { router } = renderAt('/', { cart });
    expect(await screen.findByRole('link', { name: /^Giỏ hàng\s?2\s?món$/ })).toBeTruthy();
    await screen.findByText('Tài khoản');
    useSessionStore.getState().expireSession('expired-token');
    expect(await screen.findByText('Phiên đăng nhập đã hết hạn.')).toBeTruthy();
    expect(useCartStore.getState().entryFor('stl_mock_lunch')).toEqual({ cartId: 'cart_guest_1', guestToken: 'tok_guest_1' });
    await user.click(screen.getByRole('link', { name: 'Đăng nhập lại' }));
    // /sign-in is a lazily loaded route: wait for the page, then check where the router is.
    expect(await screen.findByText('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/sign-in');
    await user.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(useSessionStore.getState().status).toBe(SessionStatus.ANONYMOUS);
  });
});

describe('takeCallbackUrl (ADR-004 D4)', () => {
  it('takes code and state out of the address bar on the callback only', () => {
    const history = { replaceState: vi.fn() };
    expect(takeCallbackUrl({ pathname: '/auth/callback', href: CALLBACK }, history)).toBe(CALLBACK);
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/auth/callback');
    expect(takeCallbackUrl({ pathname: '/', href: 'http://localhost/' }, history)).toBeNull();
    expect(history.replaceState).toHaveBeenCalledTimes(1);
  });
});
