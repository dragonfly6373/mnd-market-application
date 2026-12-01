import { createQueryClient, createStorefrontApiClient, useSessionStore } from '@mnd-market/shared-logic';
import { createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Order notifications (E02-T12, E02-T35; ADR-003 D7) against the mock of the built Web Push routes, with a fake browser.
let permission;
let subscription;
let calls;

function fakeBrowser({ supported = true, initial = 'default', existing = null } = {}) {
  permission = initial;
  subscription = existing;
  const fetchSubscription = () => subscription;
  const pushManager = {
    getSubscription: async () => fetchSubscription(),
    subscribe: vi.fn(async () => {
      subscription = { toJSON: () => ({ endpoint: 'https://push.example.test/abc', keys: { p256dh: 'p256', auth: 'au' } }), unsubscribe: vi.fn(async () => (subscription = null, true)) };
      return subscription;
    }),
  };
  if (!supported) return pushManager;
  vi.stubGlobal('Notification', { get permission() { return permission; }, requestPermission: vi.fn(async () => permission === 'denied' ? 'denied' : (permission = 'granted')) });
  vi.stubGlobal('PushManager', function PushManager() {});
  Object.defineProperty(window, 'PushManager', { value: function PushManager() {}, configurable: true });
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: async () => ({ pushManager }), register: async () => ({ pushManager }), ready: Promise.resolve({}) },
  });
  return pushManager;
}

function renderPage({ mockOptions } = {}) {
  calls = [];
  const mock = createStorefrontMockFetch(mockOptions);
  const fetchImpl = vi.fn(async (url, init) => {
    calls.push(`${init?.method ?? 'GET'} ${new URL(String(url), 'http://x').pathname}`);
    return mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: ['/notifications'] });
  return render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />);
}

beforeEach(() => {
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useSessionStore.getState().signIn('id-token-1');
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete navigator.serviceWorker;
});

describe('buyer-web notifications page (E02-T12)', () => {
  it('asks a signed-out buyer to sign in and calls nothing', async () => {
    useSessionStore.getState().signOut();
    fakeBrowser();
    renderPage();
    expect(await screen.findByText('Đăng nhập để xem đơn hàng')).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it('does not prompt on load; turning on prompts, subscribes and registers the browser subscription', async () => {
    const user = userEvent.setup();
    fakeBrowser();
    const { container } = renderPage();
    expect(await screen.findByText('Thông báo đơn hàng đang tắt trên thiết bị này.')).toBeTruthy();
    expect(Notification.requestPermission).not.toHaveBeenCalled();
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Bật thông báo' }));
    expect(await screen.findByText('Thông báo đơn hàng đang bật trên thiết bị này.')).toBeTruthy();
    expect(calls).toContain('GET /api/notifications/web-push/vapid-public-key');
    expect(calls).toContain('POST /api/me/push-subscriptions');
    expect(screen.getByRole('button', { name: 'Tắt thông báo' })).toBeTruthy();
  });

  it('turns off by deleting the backend subscription and the browser one', async () => {
    const user = userEvent.setup();
    const pushManager = fakeBrowser({ initial: 'granted' });
    renderPage();
    await screen.findByText('Thông báo đơn hàng đang tắt trên thiết bị này.');
    await user.click(screen.getByRole('button', { name: 'Bật thông báo' }));
    await screen.findByRole('button', { name: 'Tắt thông báo' });
    const browserSubscription = await pushManager.getSubscription();
    await user.click(screen.getByRole('button', { name: 'Tắt thông báo' }));
    expect(await screen.findByRole('button', { name: 'Bật thông báo' })).toBeTruthy();
    expect(calls.filter((c) => c.startsWith('DELETE /api/me/push-subscriptions/'))).toHaveLength(1);
    expect(browserSubscription.unsubscribe).toHaveBeenCalled();
  });

  it('shows the blocked note and no button when the permission is denied', async () => {
    fakeBrowser({ initial: 'denied' });
    renderPage();
    expect(await screen.findByText(/đang bị chặn/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Bật thông báo' })).toBeNull();
  });

  it('declining the prompt is not an error and registers nothing', async () => {
    const user = userEvent.setup();
    fakeBrowser();
    Notification.requestPermission.mockResolvedValue('denied');
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Bật thông báo' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Bật thông báo' }).disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(calls.some((c) => c.startsWith('POST'))).toBe(false);
  });

  it('says so when the browser has no push support', async () => {
    fakeBrowser({ supported: false });
    vi.stubGlobal('Notification', undefined);
    delete window.PushManager;
    renderPage();
    expect(await screen.findByText(/chưa hỗ trợ thông báo/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Bật thông báo' })).toBeNull();
  });

  it('shows a calm message when the backend has the channel off', async () => {
    const user = userEvent.setup();
    fakeBrowser();
    renderPage({ mockOptions: { webPush: false } });
    await user.click(await screen.findByRole('button', { name: 'Bật thông báo' }));
    expect((await screen.findByRole('alert')).textContent).toContain('chưa khả dụng');
  });

  it('saves the all-devices opt-out', async () => {
    const user = userEvent.setup();
    fakeBrowser();
    renderPage();
    const box = await screen.findByRole('checkbox', { name: /mọi thiết bị/ });
    expect(box.checked).toBe(true);
    await user.click(box);
    await waitFor(() => expect(calls).toContain('PUT /api/me/notification-preferences'));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /mọi thiết bị/ }).checked).toBe(false));
  });
});
