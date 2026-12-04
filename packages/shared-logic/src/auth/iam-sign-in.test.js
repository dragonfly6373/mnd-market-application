import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { createStorefrontMockFetch } from '../mocks/index.js';
import { resolveIamSignInConfig } from '../config/storefront-config.js';
import { setStorageBackend } from '../storage.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { SignInProblem } from './sign-in.js';
import { TOKEN_EXCHANGE_GRANT, ZALO_SUBJECT_TOKEN_TYPE, completeIamSignIn, signInWithZaloIam } from './iam-sign-in.js';
import { signInWithZalo } from './zalo-sign-in.js';

// Cutover Q3a/Q3b against IAM's documented token exchange (IAM note 2026-12-05); store-api is the mock.
const IAM = { enabled: true, tokenUrl: 'https://iam.example.test/oauth2/token', clientId: 'market-mini-app' };
const IAM_TOKEN = 'iam.access.token';
const oauth = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const granted = (extra = {}) => oauth(200, { access_token: IAM_TOKEN, token_type: 'Bearer', expires_in: 900, issued_token_type: 'urn:ietf:params:oauth:token-type:access_token', ...extra });

function setup(iamAnswer = () => granted()) {
  const mock = createStorefrontMockFetch();
  const storeCalls = [];
  const storeFetch = vi.fn(async (url, init) => {
    storeCalls.push({ url: String(url), auth: init.headers.get('Authorization') });
    return mock(url, init);
  });
  const iamFetch = vi.fn(async () => iamAnswer());
  return { apiClient: createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: storeFetch }), storeCalls, iamFetch };
}
const zalo = ({ phoneToken = 'pht_900000123' } = {}) => ({ getAccessToken: vi.fn(async () => 'zat_lan'), getPhoneToken: vi.fn(async () => phoneToken) });
const form = (iamFetch, n = 0) => Object.fromEntries(new URLSearchParams(iamFetch.mock.calls[n][1].body));

let storage;
beforeEach(() => {
  storage = new Map();
  setStorageBackend({ getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) });
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});
afterEach(() => setStorageBackend(null));

describe('resolveIamSignInConfig (the switch)', () => {
  it('is OFF unless the value is exactly true', () => {
    for (const enabled of [undefined, '', 'false', '1', 'TRUE', false]) expect(resolveIamSignInConfig({ enabled, issuer: 'https://iam.example.test' })).toEqual({ enabled: false });
  });
  it('builds the absolute token URL and defaults the client ID', () => {
    expect(resolveIamSignInConfig({ enabled: 'true', issuer: 'https://iam.example.test/' })).toEqual({ enabled: true, tokenUrl: 'https://iam.example.test/oauth2/token', clientId: 'market-mini-app' });
    expect(resolveIamSignInConfig({ enabled: true, issuer: 'https://iam.example.test', clientId: ' other ' })).toMatchObject({ clientId: 'other' });
  });
  it('ON with a missing or insecure issuer is enabled without a URL (no silent fallback)', () => {
    expect(resolveIamSignInConfig({ enabled: 'true' })).toMatchObject({ enabled: true, tokenUrl: null });
    expect(resolveIamSignInConfig({ enabled: 'true', issuer: 'http://iam.example.test' })).toMatchObject({ enabled: true, tokenUrl: null });
  });
});

describe('signInWithZaloIam (Q3a)', () => {
  it('exchanges the Zalo and phone tokens at IAM, uses the IAM token as the store bearer, and keeps nothing', async () => {
    const { apiClient, storeCalls, iamFetch } = setup();
    const platform = zalo();
    expect(await signInWithZaloIam(apiClient, platform, IAM, { fetchImpl: iamFetch })).toEqual({ ok: true, accountLinkAvailable: false });
    const [url, init] = iamFetch.mock.calls[0];
    expect(url).toBe(IAM.tokenUrl);
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    expect(Object.keys(init.headers).map((h) => h.toLowerCase())).not.toContain('authorization');
    expect(form(iamFetch)).toEqual({ grant_type: TOKEN_EXCHANGE_GRANT, subject_token: 'zat_lan', subject_token_type: ZALO_SUBJECT_TOKEN_TYPE, client_id: 'market-mini-app', phone_token: 'pht_900000123' });
    expect(storeCalls.map((c) => c.url)).toEqual(['/api/me/customer']);
    expect(storeCalls[0].auth).toBe(`Bearer ${IAM_TOKEN}`);
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.SIGNED_IN, customerId: 'cus_mock_1', accessToken: IAM_TOKEN });
    expect(storage.size).toBe(0);
    expect(storeCalls.some((c) => /zat_|pht_|iam\.access/.test(c.url))).toBe(false);
  });

  it('sends no phone_token when the buyer skips or declines, and reports accountLinkAvailable', async () => {
    const skip = setup();
    await signInWithZaloIam(skip.apiClient, zalo(), IAM, { phone: 'skip', fetchImpl: skip.iamFetch });
    expect(form(skip.iamFetch)).not.toHaveProperty('phone_token');
    const declined = setup(() => granted({ accountLinkAvailable: true }));
    const platform = { getAccessToken: async () => 'zat_lan', getPhoneToken: vi.fn(async () => { throw new Error('declined'); }) };
    expect(await signInWithZaloIam(declined.apiClient, platform, IAM, { fetchImpl: declined.iamFetch })).toEqual({ ok: true, accountLinkAvailable: true });
    expect(form(declined.iamFetch)).not.toHaveProperty('phone_token');
  });

  it('renewal never asks for the phone and only swaps the token', async () => {
    const { apiClient, storeCalls, iamFetch } = setup();
    await signInWithZaloIam(apiClient, zalo(), IAM, { fetchImpl: iamFetch });
    const platform = zalo();
    iamFetch.mockImplementation(async () => oauth(200, { access_token: 'iam.second', token_type: 'bearer' }));
    expect(await signInWithZaloIam(apiClient, platform, IAM, { renew: true, fetchImpl: iamFetch })).toEqual({ ok: true, accountLinkAvailable: false });
    expect(platform.getPhoneToken).not.toHaveBeenCalled();
    expect(form(iamFetch, 1)).not.toHaveProperty('phone_token');
    expect(useSessionStore.getState().accessToken).toBe('iam.second');
    expect(storeCalls).toHaveLength(1); // /me/customer only once: the same buyer
  });

  it.each([
    ['invalid_grant', 400, SignInProblem.ACCOUNT_REFUSED],
    ['invalid_request', 400, SignInProblem.FAILED, 'subject_token: missing'],
    ['unauthorized_client', 400, SignInProblem.FAILED],
    ['invalid_client', 401, SignInProblem.FAILED],
    ['temporarily_unavailable', 503, SignInProblem.ZALO_UNAVAILABLE],
    ['rate_limited', 429, SignInProblem.FAILED],
    ['invalid_request', 400, SignInProblem.PHONE_INVALID, 'phone_token: not accepted'],
  ])('maps %s (%i) to %s and starts no session', async (error, status, problem, error_description = '') => {
    const { apiClient, iamFetch } = setup(() => oauth(status, { error, error_description }));
    const result = await signInWithZaloIam(apiClient, zalo(), IAM, { fetchImpl: iamFetch });
    expect(result).toMatchObject({ ok: false, problem });
    expect(useSessionStore.getState().status).toBe(SessionStatus.ANONYMOUS);
  });

  it('a network failure and a malformed success are plain failures; no token leaks into the error', async () => {
    const down = setup();
    const failing = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    const network = await signInWithZaloIam(down.apiClient, zalo(), IAM, { fetchImpl: failing });
    expect(network).toMatchObject({ ok: false, problem: SignInProblem.FAILED, error: { kind: 'network' } });
    const bad = setup(() => oauth(200, { token_type: 'Bearer' }));
    expect(await signInWithZaloIam(bad.apiClient, zalo(), IAM, { fetchImpl: bad.iamFetch })).toMatchObject({ ok: false, problem: SignInProblem.FAILED });
    expect(useSessionStore.getState().status).toBe(SessionStatus.ANONYMOUS);
  });

  it('outside Zalo (empty token) or with no token URL: unavailable, no request', async () => {
    const { apiClient, iamFetch } = setup();
    const outside = { getAccessToken: async () => '', getPhoneToken: async () => null };
    expect(await signInWithZaloIam(apiClient, outside, IAM, { fetchImpl: iamFetch })).toEqual({ ok: false, problem: SignInProblem.UNAVAILABLE });
    expect(await signInWithZaloIam(apiClient, zalo(), { ...IAM, tokenUrl: null }, { fetchImpl: iamFetch })).toEqual({ ok: false, problem: SignInProblem.UNAVAILABLE });
    expect(iamFetch).not.toHaveBeenCalled();
  });
});

describe('signInWithZalo and the switch (default OFF)', () => {
  it('OFF (no iam, or enabled: false): the store-api route, IAM untouched', async () => {
    for (const binding of [zalo(), { ...zalo(), iam: { enabled: false } }]) {
      useSessionStore.setState(useSessionStore.getInitialState(), true);
      const { apiClient, storeCalls, iamFetch } = setup();
      expect(await signInWithZalo(apiClient, binding, { fetchImpl: iamFetch })).toEqual({ ok: true, accountLinkAvailable: false });
      expect(storeCalls.map((c) => c.url)).toEqual(['/api/auth/zalo-mini-app', '/api/me/customer']);
      expect(iamFetch).not.toHaveBeenCalled();
    }
  });

  it('ON: the IAM exchange, and /auth/zalo-mini-app is never called', async () => {
    const { apiClient, storeCalls, iamFetch } = setup();
    expect(await signInWithZalo(apiClient, { ...zalo(), iam: IAM }, { fetchImpl: iamFetch })).toEqual({ ok: true, accountLinkAvailable: false });
    expect(iamFetch).toHaveBeenCalledOnce();
    expect(storeCalls.map((c) => c.url)).toEqual(['/api/me/customer']);
  });
});

describe('completeIamSignIn (Q3b)', () => {
  it('uses the IAM access token as the bearer and loads the customer; an empty token is a failure', async () => {
    const { apiClient, storeCalls } = setup();
    expect(await completeIamSignIn(apiClient, { accessToken: '' })).toMatchObject({ ok: false, problem: SignInProblem.FAILED });
    expect(await completeIamSignIn(apiClient, { accessToken: IAM_TOKEN })).toEqual({ ok: true });
    expect(storeCalls.map((c) => [c.url, c.auth])).toEqual([['/api/me/customer', `Bearer ${IAM_TOKEN}`]]);
  });
});
