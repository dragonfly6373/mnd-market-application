import { describe, expect, it, vi } from 'vitest';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { createStorefrontMockFetch } from '../mocks/index.js';
import { MOCK_VAPID_PUBLIC_KEY } from '../mocks/notifications.mock.js';
import { useSessionStore } from '../stores/session-store.js';
import { fetchVapidKey, removeSubscription, saveSubscription, toPushOptedOut, toSubscriptionBody, toVapidKey, turnOffPush, vapidKeyBytes } from './web-push.js';

describe('web push adapters (E02-T12; the built shapes, E02-T35)', () => {
  it('decodes a base64url VAPID key to its 65 bytes and rejects garbage', () => {
    expect(vapidKeyBytes(MOCK_VAPID_PUBLIC_KEY)).toHaveLength(65);
    expect(vapidKeyBytes('not base64!')).toBeNull();
    expect(toVapidKey({ publicKey: MOCK_VAPID_PUBLIC_KEY })).toBe(MOCK_VAPID_PUBLIC_KEY);
    expect(toVapidKey({})).toBeNull();
    expect(toVapidKey(null)).toBeNull();
  });

  it('sends only the endpoint and the two keys, and only for https', () => {
    const json = { endpoint: 'https://push.example.test/x', expirationTime: null, keys: { p256dh: 'a', auth: 'b', extra: 'c' }, other: 1 };
    expect(toSubscriptionBody({ toJSON: () => json })).toEqual({ endpoint: 'https://push.example.test/x', keys: { p256dh: 'a', auth: 'b' } });
    expect(toSubscriptionBody({ ...json, endpoint: 'http://push.example.test/x' })).toBeNull();
    expect(toSubscriptionBody({ endpoint: 'https://p/x', keys: { p256dh: 'a' } })).toBeNull();
    expect(toSubscriptionBody(null)).toBeNull();
  });

  it('is opted in unless the web_push row says opted out', () => {
    expect(toPushOptedOut(null)).toBe(false);
    expect(toPushOptedOut({ channels: [] })).toBe(false);
    expect(toPushOptedOut({ channels: [{ channel: 'web_push', optedOut: true }] })).toBe(true);
    expect(toPushOptedOut({ channels: [{ channel: 'email', optedOut: true }] })).toBe(false);
  });
});

describe('web push calls against the built contract (E02-T35, backend E15-T08)', () => {
  const subscription = { toJSON: () => ({ endpoint: 'https://push.example.test/abc', keys: { p256dh: 'p256', auth: 'au' } }) };
  const setup = (mockOptions, wrap) => {
    useSessionStore.setState(useSessionStore.getInitialState(), true);
    useSessionStore.getState().signIn('session-1');
    const mock = createStorefrontMockFetch(mockOptions);
    return createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: wrap ? wrap(mock) : mock });
  };

  it('reads the key; the channel off (503) and a build without the route (404) both mean "not available"', async () => {
    expect(await fetchVapidKey(setup())).toBe(MOCK_VAPID_PUBLIC_KEY);
    expect(await fetchVapidKey(setup({ webPush: false }))).toBeNull();
    const missing = setup(undefined, (mock) => async (url, init) => (String(url).includes('vapid') ? new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'NOT_FOUND', message: 'x' }] }), { status: 404, headers: { 'Content-Type': 'application/json' } }) : mock(url, init)));
    expect(await fetchVapidKey(missing)).toBeNull();
    const down = setup(undefined, (mock) => async (url, init) => (String(url).includes('vapid') ? new Response('boom', { status: 500 }) : mock(url, init)));
    await expect(fetchVapidKey(down)).rejects.toMatchObject({ status: 500 });
  });

  it('registering twice gives the same ID (idempotent on the endpoint), and removing it twice is fine', async () => {
    const apiClient = setup();
    const first = await saveSubscription(apiClient, subscription);
    expect(first).toEqual(expect.any(String));
    expect(await saveSubscription(apiClient, subscription)).toBe(first);
    await removeSubscription(apiClient, first);
    await removeSubscription(apiClient, first);
  });

  it('turning off deletes the backend subscription found through the idempotent POST, then the browser one', async () => {
    setup();
    const unsubscribe = vi.fn(async () => {});
    const requests = [];
    const tracked = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: async (url, init) => { requests.push(`${init.method} ${new URL(String(url), 'http://x').pathname}`); return createStorefrontMockFetch()(url, init); } });
    await saveSubscription(tracked, subscription);
    requests.length = 0;
    await turnOffPush(tracked, subscription, unsubscribe);
    expect(requests.map((r) => r.split(' ')[0])).toEqual(['POST', 'DELETE']);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('turning off when the endpoint is another buyer\'s (409) only removes the browser subscription', async () => {
    const conflict = setup(undefined, (mock) => async (url, init) => (init.method === 'POST' && String(url).includes('push-subscriptions') ? new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'DOMAIN_CONFLICT', message: 'This subscription already exists' }] }), { status: 409, headers: { 'Content-Type': 'application/json' } }) : mock(url, init)));
    const unsubscribe = vi.fn(async () => {});
    await turnOffPush(conflict, subscription, unsubscribe);
    expect(unsubscribe).toHaveBeenCalledOnce();
    // Any other failure keeps the browser subscription: the buyer can try again.
    const broken = setup(undefined, (mock) => async (url, init) => (init.method === 'POST' && String(url).includes('push-subscriptions') ? new Response('boom', { status: 500 }) : mock(url, init)));
    const keep = vi.fn(async () => {});
    await expect(turnOffPush(broken, subscription, keep)).rejects.toMatchObject({ status: 500 });
    expect(keep).not.toHaveBeenCalled();
  });
});
