import { describe, expect, it } from 'vitest';
import { toPushOptedOut, toSubscriptionBody, toVapidKey, vapidKeyBytes } from './web-push.js';
import { MOCK_VAPID_PUBLIC_KEY } from '../mocks/notifications.mock.js';

describe('web push adapters (E02-T12, provisional shapes)', () => {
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
