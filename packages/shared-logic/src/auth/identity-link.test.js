import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { MOCK_LINKED_ZALO_PHONE_TOKEN, MOCK_LINK_CODE, MOCK_TAKEN_PHONE_TOKEN, createStorefrontMockFetch } from '../mocks/index.js';
import { setStorageBackend } from '../storage.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { IdentityLinkProblem as P, completeIdentityLink, requestIdentityLink, signInAfterLink } from './identity-link.js';
import { ZALO_DEVICE_KEY, signInWithZalo } from './zalo-sign-in.js';

// ADR-014 against the mock of the built `POST /auth/identity-link` and `/completion` (backend E02-T26).

function memoryStorage() {
  const items = new Map();
  return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), removeItem: (key) => items.delete(key) };
}

function client() {
  const fetchImpl = vi.fn(createStorefrontMockFetch());
  const calls = () => fetchImpl.mock.calls.map(([url, init]) => ({ url: String(url), auth: init.headers.get('Authorization'), body: init.body ? JSON.parse(init.body) : null }));
  return { apiClient: createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl }), calls };
}

function zalo({ user = 'lan', phoneToken = 'pht_900000123' } = {}) {
  return { getAccessToken: vi.fn(async () => `zat_${user}`), getPhoneToken: vi.fn(async () => phoneToken) };
}

/** Signs `user` in with the taken phone, so the session is Zalo-only with `accountLinkAvailable`. */
async function signedInZaloOnly(apiClient, user = 'lan') {
  const result = await signInWithZalo(apiClient, zalo({ user, phoneToken: MOCK_TAKEN_PHONE_TOKEN }));
  expect(result).toEqual({ ok: true, accountLinkAvailable: true });
}
/** A phone binding that gives the taken phone for the link. */
const linkZalo = (user = 'lan', phoneToken = MOCK_TAKEN_PHONE_TOKEN) => zalo({ user, phoneToken });

let storage;
beforeEach(() => {
  storage = memoryStorage();
  setStorageBackend(storage);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});
afterEach(() => {
  setStorageBackend(null);
  vi.useRealTimers();
});

describe('requestIdentityLink', () => {
  it('asks Zalo for fresh tokens, sends them with the Zalo session, and returns the challenge without keeping anything', async () => {
    const { apiClient, calls } = client();
    await signedInZaloOnly(apiClient);
    const platform = linkZalo();
    const result = await requestIdentityLink(apiClient, platform);
    expect(result).toMatchObject({ ok: true, challengeId: expect.stringMatching(/^otp_mock_/), maskedPhone: '+84******001' });
    expect(result.expiresAt).toBeGreaterThan(Date.now());
    expect(platform.getPhoneToken).toHaveBeenCalledOnce();
    const call = calls().at(-1);
    expect(call).toMatchObject({ url: '/api/auth/identity-link', body: { accessToken: 'zat_lan', phoneToken: MOCK_TAKEN_PHONE_TOKEN } });
    expect(call.auth).toMatch(/^Bearer ses_mock_/);
    expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN);
    expect([...storage.items.values()].join()).not.toMatch(/zat_|pht_|otp_mock/);
  });

  it('a declined or failed phone consent sends nothing and keeps the session', async () => {
    const { apiClient, calls } = client();
    await signedInZaloOnly(apiClient);
    const before = calls().length;
    expect(await requestIdentityLink(apiClient, linkZalo('lan', null))).toEqual({ ok: false, problem: P.PHONE_DECLINED });
    const failing = { getAccessToken: async () => 'zat_lan', getPhoneToken: async () => { throw new Error('denied'); } };
    expect(await requestIdentityLink(apiClient, failing)).toEqual({ ok: false, problem: P.PHONE_DECLINED });
    expect(calls().length).toBe(before);
    expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN);
  });

  it('outside Zalo (an empty access token) is unavailable', async () => {
    const { apiClient } = client();
    const outside = { getAccessToken: async () => '', getPhoneToken: async () => 'pht_900000001' };
    expect(await requestIdentityLink(apiClient, outside)).toEqual({ ok: false, problem: P.UNAVAILABLE });
  });

  it.each([
    ['an invalid phone token (400, reason invalidPhoneToken)', 'lan', 'pht_invalid', P.PHONE_INVALID],
    ['a phone nobody holds (409)', 'lan', 'pht_900000777', P.NO_HOLDER],
    ['an account that already has a Zalo identity (409)', 'lan', MOCK_LINKED_ZALO_PHONE_TOKEN, P.TARGET_LINKED],
    ['a Zalo identity with a role (409)', 'role', MOCK_TAKEN_PHONE_TOKEN, P.HOLDS_ROLE],
    ['the link flag off (404)', 'linkoff', MOCK_TAKEN_PHONE_TOKEN, P.DISABLED],
    ['OTP delivery down (503)', 'otpdown', MOCK_TAKEN_PHONE_TOKEN, P.SERVICE_UNAVAILABLE],
  ])('%s: refused with its own problem, and the session stays', async (_name, user, phoneToken, problem) => {
    const { apiClient } = client();
    await signedInZaloOnly(apiClient, user);
    const result = await requestIdentityLink(apiClient, linkZalo(user, phoneToken));
    expect(result).toMatchObject({ ok: false, problem });
    expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN);
  });

  it('a second request within 60 seconds is too many; after 60 seconds it works', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { apiClient } = client();
    await signedInZaloOnly(apiClient);
    expect((await requestIdentityLink(apiClient, linkZalo())).ok).toBe(true);
    expect(await requestIdentityLink(apiClient, linkZalo())).toMatchObject({ ok: false, problem: P.TOO_MANY });
    vi.setSystemTime(Date.now() + 61_000);
    expect((await requestIdentityLink(apiClient, linkZalo())).ok).toBe(true);
  });

  it('a refused session (401) is its own problem', async () => {
    const { apiClient } = client();
    await signedInZaloOnly(apiClient);
    // The Zalo access token belongs to another Zalo user than the session.
    const other = { getAccessToken: async () => 'zat_someoneelse', getPhoneToken: async () => MOCK_TAKEN_PHONE_TOKEN };
    expect(await requestIdentityLink(apiClient, other)).toMatchObject({ ok: false, problem: P.SESSION_ENDED });
  });
});

describe('completeIdentityLink', () => {
  async function requested() {
    const { apiClient, calls } = client();
    await signedInZaloOnly(apiClient);
    const challenge = await requestIdentityLink(apiClient, linkZalo());
    return { apiClient, calls, challengeId: challenge.challengeId };
  }

  it('links, ends the Zalo session, forgets the device, and signs in again as the existing account', async () => {
    const { apiClient, calls, challengeId } = await requested();
    const oldSession = useSessionStore.getState().accessToken;
    const platform = linkZalo();
    expect(await completeIdentityLink(apiClient, platform, { challengeId, code: MOCK_LINK_CODE })).toEqual({ ok: true, signedIn: true });
    expect(platform.getPhoneToken).toHaveBeenCalledOnce();
    const urls = calls().map((c) => c.url).slice(-3);
    expect(urls).toEqual(['/api/auth/identity-link/completion', '/api/auth/zalo-mini-app', '/api/me/customer']);
    expect(calls().at(-2).body).toEqual({ accessToken: 'zat_lan', phoneToken: MOCK_TAKEN_PHONE_TOKEN });
    const state = useSessionStore.getState();
    expect(state).toMatchObject({ status: SessionStatus.SIGNED_IN, customerId: 'cus_mock_2' });
    expect(state.accessToken).not.toBe(oldSession);
    // The only thing kept is the new device token (the old one was forgotten).
    expect([...storage.items.keys()]).toEqual([ZALO_DEVICE_KEY]);
    expect([...storage.items.values()].join()).not.toMatch(/zat_|pht_|otp_mock|123456|ses_mock/);
  });

  it('a wrong code is its own problem and keeps the session; three wrong codes kill the challenge', async () => {
    const { apiClient, challengeId } = await requested();
    for (let i = 0; i < 3; i += 1) expect(await completeIdentityLink(apiClient, linkZalo(), { challengeId, code: '000000' })).toEqual({ ok: false, problem: P.CODE_WRONG });
    expect(await completeIdentityLink(apiClient, linkZalo(), { challengeId, code: MOCK_LINK_CODE })).toEqual({ ok: false, problem: P.CODE_WRONG });
    expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN);
  });

  it('an expired code (410) is its own problem', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { apiClient, challengeId } = await requested();
    vi.setSystemTime(Date.now() + 5 * 60 * 1000 + 1000);
    expect(await completeIdentityLink(apiClient, linkZalo(), { challengeId, code: MOCK_LINK_CODE })).toEqual({ ok: false, problem: P.CODE_EXPIRED });
    expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN);
  });

  it('after a completed link the old challenge cannot be reused by the new session', async () => {
    const { apiClient, challengeId } = await requested();
    await completeIdentityLink(apiClient, linkZalo(), { challengeId, code: MOCK_LINK_CODE });
    const result = await completeIdentityLink(apiClient, linkZalo(), { challengeId, code: MOCK_LINK_CODE });
    // The new session belongs to the existing account, which never owned this challenge.
    expect(result).toEqual({ ok: false, problem: P.CODE_WRONG });
  });

  it('linked but the new sign-in fails: reported as linked, and signInAfterLink() can finish it', async () => {
    const { apiClient, challengeId } = await requested();
    // The buyer declines the second consent: the account now has a verified phone, so the device needs the proof.
    const declining = linkZalo('lan', null);
    const result = await completeIdentityLink(apiClient, declining, { challengeId, code: MOCK_LINK_CODE });
    expect(result).toEqual({ ok: true, signedIn: false, signInProblem: 'verification-required' });
    expect(useSessionStore.getState().status).toBe(SessionStatus.ANONYMOUS);
    expect(await signInAfterLink(apiClient, linkZalo())).toEqual({ ok: true });
    expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN);
  });

  const refused = (status, errors, hasReason = () => false) => Object.assign(new Error('x'), { status, errors, hasReason });
  const completeWith = (error) => completeIdentityLink({ post: vi.fn().mockRejectedValue(error) }, zalo(), { challengeId: 'c', code: '123456' });

  it.each([
    ['holdsRole', P.HOLDS_ROLE],
    ['notAZaloOnlyIdentity', P.NOT_ZALO_ONLY],
    ['noPhoneHolder', P.NO_HOLDER],
    ['targetHasZalo', P.TARGET_LINKED],
    ['phoneHolderChanged', P.PHONE_CHANGED],
    ['targetUnavailable', P.TARGET_UNAVAILABLE],
    ['codeAlreadyUsed', P.CODE_USED],
  ])('a 409 with reason %s is %s', async (reason, problem) => {
    expect(await completeWith(refused(409, [{ code: 'DOMAIN_CONFLICT', message: 'x', reason }]))).toEqual({ ok: false, problem });
  });

  it('a 409 with an unknown reason, or the old message only, is a plain conflict (no message fallback)', async () => {
    for (const entry of [{ code: 'DOMAIN_CONFLICT', message: 'x', reason: 'somethingNew' }, { code: 'DOMAIN_CONFLICT', message: 'This code has already been used' }]) {
      expect(await completeWith(refused(409, [entry]))).toEqual({ ok: false, problem: P.CONFLICT });
    }
  });

  it('a 400 is a wrong code only with reason invalidCode; a 410 is expired only with reason codeExpired', async () => {
    const only = (wanted) => (name) => name === wanted;
    expect(await completeWith(refused(400, [], only('invalidCode')))).toEqual({ ok: false, problem: P.CODE_WRONG });
    expect((await completeWith(refused(400, []))).problem).toBe(P.FAILED);
    expect(await completeWith(refused(410, [], only('codeExpired')))).toEqual({ ok: false, problem: P.CODE_EXPIRED });
    expect((await completeWith(refused(410, []))).problem).toBe(P.FAILED);
  });
});
