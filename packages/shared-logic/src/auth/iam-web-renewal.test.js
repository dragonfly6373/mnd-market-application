import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '@mnd-market/api-client';
import { SessionStatus, getAccessToken, useSessionStore } from '../stores/session-store.js';
import { RENEW_BEFORE_EXPIRY_MS, accessTokenExpiry, createIamWebRenewal } from './iam-web-renewal.js';

const TOKEN_URL = 'https://iam.example.test/oauth2/token';
const NOW = 1_800_000_000_000;
const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (expMs) => `${b64({ alg: 'RS256' })}.${b64({ exp: Math.floor(expMs / 1000) })}.sig`;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const form = (fetchImpl, n = 0) => Object.fromEntries(new URLSearchParams(fetchImpl.mock.calls[n][1].body));
const grant = (n) => json(200, { access_token: jwt(NOW + 600_000 * (n + 1)), refresh_token: `rt-${n + 1}`, token_type: 'Bearer', expires_in: 600 });

let timers;
const setTimer = (fn, ms) => {
  timers.push({ fn, ms });
  return timers.length;
};
const clearTimer = (id) => {
  timers[id - 1] = null;
};
const make = (fetchImpl) => createIamWebRenewal({ tokenUrl: TOKEN_URL, clientId: 'market-web' }, { fetchImpl, now: () => NOW, setTimer, clearTimer });
const signedIn = (token) => {
  useSessionStore.getState().signIn(token);
  useSessionStore.getState().setCustomerId('c1');
};

beforeEach(() => {
  timers = [];
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});
afterEach(() => vi.restoreAllMocks());

describe('IAM web renewal', () => {
  it('sends the documented request, stores the rotated token every time, and keeps the customer', async () => {
    let n = 0;
    const fetchImpl = vi.fn(async () => grant(n++));
    const renewal = make(fetchImpl);
    const first = jwt(NOW + 600_000);
    signedIn(first);
    renewal.start({ accessToken: first, refreshToken: 'rt-0' });
    await renewal.renew();
    await renewal.renew();
    expect(form(fetchImpl, 0)).toEqual({ grant_type: 'refresh_token', client_id: 'market-web', refresh_token: 'rt-0' });
    expect(form(fetchImpl, 1).refresh_token).toBe('rt-1'); // the rotated token, not the spent one
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBeUndefined();
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.SIGNED_IN, customerId: 'c1', accessToken: jwt(NOW + 1_200_000) });
    renewal.dispose();
  });

  it('schedules the next renewal one minute before the token expires', async () => {
    const fetchImpl = vi.fn(async () => grant(1));
    const renewal = make(fetchImpl);
    const first = jwt(NOW + 600_000);
    signedIn(first);
    renewal.start({ accessToken: first, refreshToken: 'rt-0' });
    expect(timers.at(-1).ms).toBe(600_000 - RENEW_BEFORE_EXPIRY_MS);
    timers.at(-1).fn();
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(timers.at(-1).ms).toBe(1_200_000 - RENEW_BEFORE_EXPIRY_MS));
    renewal.dispose();
  });

  it('runs one renewal at a time: concurrent callers share it', async () => {
    let release;
    const fetchImpl = vi.fn(() => new Promise((resolve) => (release = () => resolve(grant(0)))));
    const renewal = make(fetchImpl);
    signedIn('old');
    renewal.start({ accessToken: 'old', refreshToken: 'rt-0', expiresIn: 600 });
    const all = [renewal.renew(), renewal.renew(), renewal.renewAfterUnauthorized({ accessToken: 'old' })];
    release();
    const tokens = await Promise.all(all);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(new Set(tokens).size).toBe(1);
    renewal.dispose();
  });

  it('ends the session cleanly on invalid_grant and forgets the token', async () => {
    const fetchImpl = vi.fn(async () => json(400, { error: 'invalid_grant' }));
    const renewal = make(fetchImpl);
    signedIn('old');
    renewal.start({ accessToken: 'old', refreshToken: 'rt-0', expiresIn: 600 });
    expect(await renewal.renew()).toBeNull();
    expect(useSessionStore.getState()).toMatchObject({ status: SessionStatus.EXPIRED, accessToken: null, customerId: null });
    expect(await renewal.renew()).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1); // no token left to present
    renewal.dispose();
  });

  it('ends the session after a network failure (the token may be spent) and does not retry with it', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('network');
    });
    const renewal = make(fetchImpl);
    signedIn('old');
    renewal.start({ accessToken: 'old', refreshToken: 'rt-0', expiresIn: 600 });
    await renewal.renew();
    expect(useSessionStore.getState().status).toBe(SessionStatus.EXPIRED);
    await renewal.renew();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    renewal.dispose();
  });

  it('keeps the session and the token on 429 and 503, and tries again later', async () => {
    const answers = [json(429, { error: 'slow_down' }), json(503, { error: 'temporarily_unavailable' }), grant(0)];
    const fetchImpl = vi.fn(async () => answers.shift());
    const renewal = make(fetchImpl);
    signedIn('old');
    renewal.start({ accessToken: 'old', refreshToken: 'rt-0', expiresIn: 600 });
    await renewal.renew();
    await renewal.renew();
    expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN);
    await renewal.renew();
    expect(fetchImpl.mock.calls.map((_, i) => form(fetchImpl, i).refresh_token)).toEqual(['rt-0', 'rt-0', 'rt-0']);
    renewal.dispose();
  });

  it('revokes the refresh token on an explicit sign-out, and stops', async () => {
    const fetchImpl = vi.fn(async () => json(200, {}));
    const renewal = make(fetchImpl);
    signedIn('old');
    renewal.start({ accessToken: 'old', refreshToken: 'rt-0', expiresIn: 600 });
    useSessionStore.getState().signOut();
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
    expect(fetchImpl.mock.calls[0][0]).toBe('https://iam.example.test/oauth2/revoke');
    expect(form(fetchImpl)).toEqual({ token: 'rt-0', token_type_hint: 'refresh_token', client_id: 'market-web' });
    expect(timers.filter(Boolean)).toHaveLength(0);
    expect(await renewal.renew()).toBeNull();
    renewal.dispose();
  });

  it('starts nothing when IAM sent no refresh token', () => {
    const renewal = make(vi.fn());
    renewal.start({ accessToken: 'old', refreshToken: undefined });
    expect(timers).toHaveLength(0);
    renewal.dispose();
  });

  it('reads the expiry from exp, else expires_in', () => {
    expect(accessTokenExpiry(jwt(NOW + 5000))).toBe(NOW + 5000);
    expect(accessTokenExpiry('opaque', { expiresIn: 60, now: NOW })).toBe(NOW + 60_000);
    expect(accessTokenExpiry('opaque')).toBeNull();
  });
});

describe('the API client on a 401 with renewal', () => {
  const envelope = (data) => json(200, { data, meta: null, errors: null });
  const unauthorized = () => json(401, { data: null, meta: null, errors: [{ code: 'UNAUTHORIZED', message: 'x' }] });

  it('renews once and retries with the new token, for concurrent requests too', async () => {
    const renewAccessToken = vi.fn(async () => {
      useSessionStore.getState().renew('new');
      return 'new';
    });
    const seen = [];
    const fetchImpl = vi.fn(async (_url, init) => {
      const auth = init.headers.get('Authorization');
      seen.push(auth);
      return auth === 'Bearer new' ? envelope({ ok: true }) : unauthorized();
    });
    signedIn('old');
    const client = createApiClient({ fetchImpl, getAccessToken, renewAccessToken, onUnauthorized: ({ accessToken }) => useSessionStore.getState().expireSession(accessToken) });
    const [a, b] = await Promise.all([client.get('/x'), client.get('/y')]);
    expect([a.data, b.data]).toEqual([{ ok: true }, { ok: true }]);
    expect(seen.filter((auth) => auth === 'Bearer new')).toHaveLength(2);
    expect(useSessionStore.getState().status).toBe(SessionStatus.SIGNED_IN);
  });

  it('falls through to expiry when renewal gives nothing, and retries only once', async () => {
    const fetchImpl = vi.fn(async () => unauthorized());
    signedIn('old');
    const client = createApiClient({ fetchImpl, getAccessToken, renewAccessToken: async () => null, onUnauthorized: ({ accessToken }) => useSessionStore.getState().expireSession(accessToken) });
    await expect(client.get('/x')).rejects.toMatchObject({ status: 401 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(useSessionStore.getState().status).toBe(SessionStatus.EXPIRED);
  });

  it('switch OFF: no renewal option means the old 401 behavior', async () => {
    const fetchImpl = vi.fn(async () => unauthorized());
    signedIn('old');
    const client = createApiClient({ fetchImpl, getAccessToken, onUnauthorized: ({ accessToken }) => useSessionStore.getState().expireSession(accessToken) });
    await expect(client.get('/x')).rejects.toMatchObject({ status: 401 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(useSessionStore.getState().status).toBe(SessionStatus.EXPIRED);
  });
});
