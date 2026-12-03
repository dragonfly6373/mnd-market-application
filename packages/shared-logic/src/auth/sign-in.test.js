import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { resolveSignInConfig } from '../config/storefront-config.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { SignInProblem, completeSignIn, loadCustomer, safeReturnPath, signInPath } from './sign-in.js';

const PK = 'pk_test_storefront';
const ID_TOKEN = 'eyJ.id-token-from-the-issuer.sig';
const envelope = (data, status = 200) => new Response(JSON.stringify({ data, meta: null, errors: [] }), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status, code = 'ERR') => new Response(JSON.stringify({ data: null, meta: null, errors: [{ code, message: code }] }), { status, headers: { 'Content-Type': 'application/json' } });

/** A backend answering /auth/login and /me/customer as the caller says; records each request. */
function backend({ login, customer = () => envelope({ id: 'cus_1', email: 'buyer@example.test', phone: null }, 201) }) {
  const calls = [];
  const fetchImpl = vi.fn(async (url, init) => {
    const path = new URL(String(url), 'http://x').pathname;
    calls.push({ path, auth: init.headers.get('Authorization'), body: init.body ? JSON.parse(init.body) : null });
    if (path === '/api/auth/login') return login();
    if (path === '/api/me/customer') return customer();
    return failure(404);
  });
  return { apiClient: createStorefrontApiClient({ publishableKey: PK, fetchImpl }), calls };
}

const LOGIN = { state: 'AUTHENTICATED', authIdentityId: 'aid_1', provider: 'oidc', challengeToken: null, sessionToken: null, sessionExpiresAt: null, deviceToken: 'dev_new_1', phoneVerificationRequired: true };

beforeEach(() => useSessionStore.setState(useSessionStore.getInitialState(), true));

describe('completeSignIn (ADR-004 D3, D6)', () => {
  it('a buyer without a verified phone: the ID token is the bearer, then the customer is loaded; the device token is dropped', async () => {
    const { apiClient, calls } = backend({ login: () => envelope(LOGIN) });
    expect(await completeSignIn(apiClient, { idToken: ID_TOKEN })).toEqual({ ok: true });
    expect(calls.map((c) => c.path)).toEqual(['/api/auth/login', '/api/me/customer']);
    expect(calls[0]).toMatchObject({ auth: null, body: { idToken: ID_TOKEN } });
    expect(calls[1].auth).toBe(`Bearer ${ID_TOKEN}`);
    expect(useSessionStore.getState()).toEqual(expect.objectContaining({ accessToken: ID_TOKEN, status: SessionStatus.SIGNED_IN, customerId: 'cus_1' }));
    expect(JSON.stringify(useSessionStore.getState())).not.toMatch(/dev_new_1|buyer@example/);
  });

  it('uses the backend session token when there is one', async () => {
    const { apiClient, calls } = backend({ login: () => envelope({ ...LOGIN, sessionToken: 'iam_session_1', deviceToken: null, phoneVerificationRequired: false }) });
    expect(await completeSignIn(apiClient, { idToken: ID_TOKEN })).toEqual({ ok: true });
    expect(calls[1].auth).toBe('Bearer iam_session_1');
    expect(useSessionStore.getState().accessToken).toBe('iam_session_1');
  });

  it('starts no session for the device check, TOTP, or an unknown state; the challenge is dropped', async () => {
    for (const [state, problem] of [
      ['DEVICE_VERIFICATION_PENDING', SignInProblem.VERIFICATION_REQUIRED],
      ['MFA_PENDING', SignInProblem.MFA_REQUIRED],
      ['SOMETHING_NEW', SignInProblem.FAILED],
    ]) {
      const { apiClient, calls } = backend({ login: () => envelope({ ...LOGIN, state, challengeToken: 'challenge_1' }) });
      expect(await completeSignIn(apiClient, { idToken: ID_TOKEN })).toEqual({ ok: false, problem });
      expect(calls).toHaveLength(1);
      expect(useSessionStore.getState()).toMatchObject({ accessToken: null, status: SessionStatus.ANONYMOUS });
    }
  });

  it.each([
    [401, 'VALIDATION_ERROR'],
    [401, 'UNAUTHORIZED'],
    [403, 'VALIDATION_ERROR'],
    [403, 'FORBIDDEN'],
  ])('a %i with envelope code %s (backend E20-T10) is a refused account', async (status, code) => {
    expect(await completeSignIn(backend({ login: () => failure(status, code) }).apiClient, { idToken: ID_TOKEN })).toEqual({ ok: false, problem: SignInProblem.ACCOUNT_REFUSED });
  });

  it('explains a refused account, and reports other failures by kind', async () => {
    expect(await completeSignIn(backend({ login: () => failure(401) }).apiClient, { idToken: ID_TOKEN })).toEqual({ ok: false, problem: SignInProblem.ACCOUNT_REFUSED });
    const offline = await completeSignIn(backend({ login: () => Promise.reject(new TypeError('Failed to fetch')) }).apiClient, { idToken: ID_TOKEN });
    expect(offline).toMatchObject({ ok: false, problem: SignInProblem.FAILED, error: { kind: 'network' } });
    expect(await completeSignIn(backend({ login: () => envelope(LOGIN) }).apiClient, { idToken: '' })).toEqual({ ok: false, problem: SignInProblem.FAILED });
  });

  it('keeps the session when the customer cannot load, and the retry completes it', async () => {
    let fail = true;
    const { apiClient } = backend({ login: () => envelope(LOGIN), customer: () => (fail ? failure(503) : envelope({ id: 'cus_2' })) });
    expect(await completeSignIn(apiClient, { idToken: ID_TOKEN })).toMatchObject({ ok: false, problem: SignInProblem.CUSTOMER_FAILED });
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.SIGNED_IN, customerId: null });
    fail = false;
    expect(await loadCustomer(apiClient)).toEqual({ ok: true });
    expect(useSessionStore.getState().customerId).toBe('cus_2');
  });

  it('treats a 401 from /me/customer as a refused account, with the session expired', async () => {
    const { apiClient } = backend({ login: () => envelope(LOGIN), customer: () => failure(401) });
    expect(await completeSignIn(apiClient, { idToken: ID_TOKEN })).toEqual({ ok: false, problem: SignInProblem.ACCOUNT_REFUSED });
    expect(useSessionStore.getState()).toMatchObject({ accessToken: null, status: SessionStatus.EXPIRED, customerId: null });
  });
});

describe('session store customer (memory only)', () => {
  it('sets the customer only while signed in, and clears it with the session', () => {
    const store = useSessionStore.getState();
    store.setCustomerId('cus_late');
    expect(useSessionStore.getState().customerId).toBeNull();
    store.signIn('jwt-1');
    useSessionStore.getState().setCustomerId('cus_1');
    useSessionStore.getState().expireSession('jwt-1');
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.EXPIRED, customerId: null });
    useSessionStore.getState().signIn('jwt-2');
    useSessionStore.getState().setCustomerId('cus_1');
    useSessionStore.getState().signOut();
    expect(useSessionStore.getState().customerId).toBeNull();
  });
});

describe('return path and sign-in route', () => {
  it('keeps same-origin paths and refuses everything else', () => {
    expect(safeReturnPath('/stalls/stl_1?x=1')).toBe('/stalls/stl_1?x=1');
    for (const bad of ['//evil.test/x', '/\\evil.test', 'https://evil.test', 'stalls', '/auth/callback', '/sign-in?returnTo=/x', '/a b', '/a\nb', undefined, `/${'x'.repeat(600)}`]) {
      expect(safeReturnPath(bad)).toBe('/');
    }
    expect(signInPath('/stalls/stl_1')).toBe('/sign-in?returnTo=%2Fstalls%2Fstl_1');
    expect(signInPath('/')).toBe('/sign-in');
    expect(signInPath('//evil.test')).toBe('/sign-in');
  });
});

describe('resolveSignInConfig (ADR-004 D2)', () => {
  it('needs an https issuer (http only on this machine) and a client ID', () => {
    expect(resolveSignInConfig({ issuer: 'https://id.example.test/realms/market/', clientId: ' mnd-market-web ' })).toEqual({
      available: true,
      issuer: 'https://id.example.test/realms/market',
      clientId: 'mnd-market-web',
    });
    expect(resolveSignInConfig({ issuer: 'http://localhost:8180/realms/dev', clientId: 'web' })).toMatchObject({ available: true });
    for (const values of [{}, { issuer: 'https://id.example.test' }, { clientId: 'web' }, { issuer: 'http://id.example.test', clientId: 'web' }, { issuer: 'not a url', clientId: 'web' }, { issuer: 'https://id.example.test/?x=1', clientId: 'web' }, { issuer: 'https://id.example.test', clientId: 'a b' }]) {
      expect(resolveSignInConfig(values)).toEqual({ available: false });
    }
  });
});
