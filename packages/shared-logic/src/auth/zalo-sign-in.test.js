import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { MOCK_TAKEN_PHONE_TOKEN, createStorefrontMockFetch } from '../mocks/index.js';
import { setStorageBackend } from '../storage.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { SignInProblem } from './sign-in.js';
import { ZALO_DEVICE_KEY, forgetZaloDevice, renewZaloSession, signInWithZalo } from './zalo-sign-in.js';

// ADR-012 against the mock of the built `POST /auth/zalo-mini-app` (backend E02-T25, ADR-068; R20 answered).

/** A storage backend in memory, standing in for Zalo native storage; records each write. */
function memoryStorage() {
  const items = new Map();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  };
}

function client() {
  const mock = createStorefrontMockFetch();
  const fetchImpl = vi.fn(mock);
  const calls = () => fetchImpl.mock.calls.map(([url, init]) => ({ url: String(url), auth: init.headers.get('Authorization'), body: init.body ? JSON.parse(init.body) : null }));
  return { apiClient: createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl }), calls };
}

/** The platform binding: a Zalo user's access token and, when the buyer agrees, a phone token. */
function zalo({ user = 'lan', phoneToken = 'pht_900000123' } = {}) {
  return { getAccessToken: vi.fn(async () => `zat_${user}`), getPhoneToken: vi.fn(async () => phoneToken) };
}

let storage;
beforeEach(() => {
  storage = memoryStorage();
  setStorageBackend(storage);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});
afterEach(() => setStorageBackend(null));

const signInCalls = (calls) => calls().filter((c) => c.url.endsWith('/auth/zalo-mini-app'));
const keptDevice = () => JSON.parse(storage.items.get(ZALO_DEVICE_KEY) ?? 'null');

describe('signInWithZalo (ADR-012 D2, D3, D5)', () => {
  it('first time on a device: asks for the phone, keeps only the device token, then loads the customer', async () => {
    const { apiClient, calls } = client();
    const platform = zalo();
    expect(await signInWithZalo(apiClient, platform)).toEqual({ ok: true, accountLinkAvailable: false });
    expect(platform.getPhoneToken).toHaveBeenCalledOnce();
    expect(signInCalls(calls).map((c) => c.body)).toEqual([{ accessToken: 'zat_lan', phoneToken: 'pht_900000123' }]);
    expect(calls().map((c) => c.url)).toEqual(['/api/auth/zalo-mini-app', '/api/me/customer']);
    expect(calls()[1].auth).toMatch(/^Bearer ses_mock_/);
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.SIGNED_IN, customerId: 'cus_mock_1' });
    // Only the device token is kept, under one key; no Zalo token, phone token, or session token.
    expect([...storage.items.keys()]).toEqual([ZALO_DEVICE_KEY]);
    expect(keptDevice()).toEqual({ deviceToken: expect.stringMatching(/^dev_mock_/) });
    expect([...storage.items.values()].join()).not.toMatch(/zat_|pht_|ses_mock/);
    expect(calls().some((c) => /zat_|pht_|dev_mock|ses_mock/.test(c.url))).toBe(false);
  });

  it('later on the same device: sends the kept device token and asks for nothing', async () => {
    const { apiClient, calls } = client();
    await signInWithZalo(apiClient, zalo());
    const { deviceToken } = keptDevice();
    useSessionStore.getState().signOut();
    const platform = zalo();
    expect(await signInWithZalo(apiClient, platform)).toEqual({ ok: true, accountLinkAvailable: false });
    expect(platform.getPhoneToken).not.toHaveBeenCalled();
    expect(signInCalls(calls).at(-1).body).toEqual({ accessToken: 'zat_lan', deviceToken });
  });

  it('declined phone consent: signs in without the phone, and is not asked again on this device', async () => {
    const { apiClient, calls } = client();
    expect(await signInWithZalo(apiClient, zalo({ phoneToken: null }))).toEqual({ ok: true, accountLinkAvailable: false });
    expect(signInCalls(calls)[0].body).toEqual({ accessToken: 'zat_lan' });
    useSessionStore.getState().signOut();
    const again = zalo();
    expect(await signInWithZalo(apiClient, again)).toMatchObject({ ok: true });
    expect(again.getPhoneToken).not.toHaveBeenCalled();
  });

  it('a phone held by another account: signed in, with the link notice', async () => {
    const { apiClient } = client();
    expect(await signInWithZalo(apiClient, zalo({ phoneToken: MOCK_TAKEN_PHONE_TOKEN }))).toEqual({ ok: true, accountLinkAvailable: true });
    expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN);
  });

  it('a kept token the backend no longer trusts: forgotten, then the phone is asked once more', async () => {
    const { apiClient, calls } = client();
    await signInWithZalo(apiClient, zalo());
    storage.items.set(ZALO_DEVICE_KEY, JSON.stringify({ deviceToken: 'dev_revoked' }));
    useSessionStore.getState().signOut();
    const platform = zalo();
    expect(await signInWithZalo(apiClient, platform)).toMatchObject({ ok: true });
    expect(platform.getPhoneToken).toHaveBeenCalledOnce();
    expect(signInCalls(calls).slice(-2).map((c) => Object.keys(c.body).sort())).toEqual([['accessToken', 'deviceToken'], ['accessToken', 'phoneToken']]);
    expect(keptDevice().deviceToken).not.toBe('dev_revoked');
  });

  it('a renewal never asks: with a trusted token it renews, without one it ends (ADR-012 D4)', async () => {
    const { apiClient } = client();
    await signInWithZalo(apiClient, zalo());
    const first = useSessionStore.getState().accessToken;
    const renewal = zalo();
    expect(await signInWithZalo(apiClient, renewal, { renew: true })).toMatchObject({ ok: true });
    expect(useSessionStore.getState().accessToken).not.toBe(first);
    expect(renewal.getPhoneToken).not.toHaveBeenCalled();

    storage.items.set(ZALO_DEVICE_KEY, JSON.stringify({ deviceToken: 'dev_revoked' }));
    expect(await signInWithZalo(apiClient, renewal, { renew: true })).toEqual({ ok: false, problem: SignInProblem.RENEWAL_NEEDS_PHONE });
    expect(renewal.getPhoneToken).not.toHaveBeenCalled();
    expect(storage.items.has(ZALO_DEVICE_KEY)).toBe(false);
  });

  it('a phone given later upgrades the kept unverified device in place: no new token comes back (backend ADR-068 D2)', async () => {
    const { apiClient, calls } = client();
    // First sign-in declines the phone: the device is registered unverified and its token kept.
    expect(await signInWithZalo(apiClient, zalo({ phoneToken: null }))).toMatchObject({ ok: true });
    const first = keptDevice().deviceToken;
    // The same device later sends a phone token together with its token (the account-linking path).
    const { data } = await apiClient.post('/auth/zalo-mini-app', { accessToken: 'zat_lan', phoneToken: 'pht_900000123', deviceToken: first });
    expect(data).toMatchObject({ state: 'AUTHENTICATED', phoneVerificationRequired: false });
    expect(data.sessionToken).toEqual(expect.any(String));
    expect(data.sessionExpiresAt).toEqual(expect.any(String));
    expect(data.deviceToken).toBeUndefined();
    expect(keptDevice().deviceToken).toBe(first);
    expect(signInCalls(calls)).toHaveLength(2);
  });

  it('an AUTHENTICATED answer without a session token is a failure, never a sign-in', async () => {
    const mock = createStorefrontMockFetch();
    const fetchImpl = async (url, init) => {
      const response = await mock(url, init);
      if (!String(url).endsWith('/auth/zalo-mini-app')) return response;
      const body = await response.json();
      const rest = { ...body.data };
      delete rest.sessionToken;
      return new Response(JSON.stringify({ ...body, data: rest }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const apiClient = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl });
    expect(await signInWithZalo(apiClient, zalo())).toEqual({ ok: false, problem: SignInProblem.FAILED });
    expect(useSessionStore.getState().status).toBe(SessionStatus.ANONYMOUS);
  });

  it('a 400 without the invalidPhoneToken reason is a plain failure, not a phone refusal (backend ADR-070)', async () => {
    const fetchImpl = async () => new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'VALIDATION_ERROR', message: 'Some other field is wrong' }] }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    const apiClient = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl });
    expect(await signInWithZalo(apiClient, zalo())).toMatchObject({ ok: false, problem: SignInProblem.FAILED });
  });

  it('an invalid phone token: nothing kept; the buyer can continue without the phone', async () => {
    const { apiClient, calls } = client();
    expect(await signInWithZalo(apiClient, zalo({ phoneToken: 'pht_invalid' }))).toEqual({ ok: false, problem: SignInProblem.PHONE_INVALID });
    expect(storage.items.size).toBe(0);
    expect(useSessionStore.getState().status).toBe(SessionStatus.ANONYMOUS);
    expect(await signInWithZalo(apiClient, zalo({ phoneToken: 'pht_invalid' }), { phone: 'skip' })).toMatchObject({ ok: true });
    expect(signInCalls(calls).at(-1).body).toEqual({ accessToken: 'zat_lan' });
  });

  it('explains what it cannot finish: outside Zalo, Zalo down, a refused token, an authenticator code, a phone check after declining', async () => {
    const { apiClient, calls } = client();
    expect(await signInWithZalo(apiClient, { getAccessToken: async () => '', getPhoneToken: async () => null })).toEqual({ ok: false, problem: SignInProblem.UNAVAILABLE });
    expect(calls()).toEqual([]);
    expect(await signInWithZalo(apiClient, zalo({ user: 'unreachable' }))).toMatchObject({ ok: false, problem: SignInProblem.ZALO_UNAVAILABLE });
    expect(await signInWithZalo(apiClient, zalo({ user: 'expired' }))).toEqual({ ok: false, problem: SignInProblem.ACCOUNT_REFUSED });
    expect(await signInWithZalo(apiClient, zalo({ user: 'mfa' }))).toEqual({ ok: false, problem: SignInProblem.MFA_REQUIRED });
    // An account with a phone, on a new device, whose buyer declines to share it this time.
    await signInWithZalo(apiClient, zalo({ user: 'binh' }));
    useSessionStore.getState().signOut();
    await forgetZaloDevice();
    expect(await signInWithZalo(apiClient, zalo({ user: 'binh', phoneToken: null }))).toEqual({ ok: false, problem: SignInProblem.VERIFICATION_REQUIRED });
    expect(useSessionStore.getState().status).toBe(SessionStatus.ANONYMOUS);
  });

  it('a Zalo binding that throws (the consent sheet closed) counts as a declined phone', async () => {
    const { apiClient, calls } = client();
    const platform = { getAccessToken: async () => 'zat_lan', getPhoneToken: vi.fn(async () => Promise.reject(new Error('User denied'))) };
    expect(await signInWithZalo(apiClient, platform)).toMatchObject({ ok: true });
    expect(signInCalls(calls)[0].body).toEqual({ accessToken: 'zat_lan' });
  });

  it('forgetZaloDevice() deletes the kept token (sign-out, ADR-012 D3)', async () => {
    const { apiClient } = client();
    await signInWithZalo(apiClient, zalo());
    await forgetZaloDevice();
    expect(storage.items.has(ZALO_DEVICE_KEY)).toBe(false);
  });
});

describe('renewZaloSession (ADR-012 D4)', () => {
  it('renews a live session in place: a new token, the same customer, no prompt and no customer call', async () => {
    const { apiClient, calls } = client();
    await signInWithZalo(apiClient, zalo());
    const { accessToken, customerId } = useSessionStore.getState();
    const before = calls().length;
    const platform = zalo();
    expect(await renewZaloSession(apiClient, platform)).toMatchObject({ ok: true });
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.SIGNED_IN, customerId });
    expect(useSessionStore.getState().accessToken).not.toBe(accessToken);
    expect(calls().slice(before).map((c) => c.url)).toEqual(['/api/auth/zalo-mini-app']);
    expect(platform.getPhoneToken).not.toHaveBeenCalled();
  });

  it('brings an expired session back, and loads the customer again', async () => {
    const { apiClient } = client();
    await signInWithZalo(apiClient, zalo());
    useSessionStore.getState().expireSession(useSessionStore.getState().accessToken);
    expect(await renewZaloSession(apiClient, zalo())).toMatchObject({ ok: true });
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.SIGNED_IN, customerId: 'cus_mock_1' });
  });

  it('ends the session when renewing would need the phone, and keeps it through a passing Zalo outage', async () => {
    const { apiClient } = client();
    await signInWithZalo(apiClient, zalo());
    expect(await renewZaloSession(apiClient, zalo({ user: 'unreachable' }))).toMatchObject({ ok: false, problem: SignInProblem.ZALO_UNAVAILABLE });
    expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN);
    storage.items.set(ZALO_DEVICE_KEY, JSON.stringify({ deviceToken: 'dev_revoked' }));
    expect(await renewZaloSession(apiClient, zalo())).toEqual({ ok: false, problem: SignInProblem.RENEWAL_NEEDS_PHONE });
    expect(useSessionStore.getState().status).toBe(SessionStatus.EXPIRED);
  });
});
