import { useQueryClient } from '@tanstack/react-query';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../query/query-client.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import {
  ApiClientProvider,
  ApiRequestError,
  ErrorKind,
  StorefrontProvider,
  createStorefrontApiClient,
  useApiClient,
} from './storefront-api.js';

const PK = 'pk_3f2c9a1e-0000-4000-8000-000000000000_cHVibGlzaGFibGU';
const envelope = (data) => JSON.stringify({ data, meta: null, errors: [] });

function fakeFetch(status = 200, body = envelope({ ok: true })) {
  return vi.fn(async () => new Response(body, { status, headers: { 'Content-Type': 'application/json' } }));
}

beforeEach(() => {
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

const storefrontClient = (options) => createStorefrontApiClient({ publishableKey: PK, ...options });

describe('createStorefrontApiClient', () => {
  it('sends the configured key alone while nobody is signed in', async () => {
    const fetchImpl = fakeFetch();
    await expect(storefrontClient({ fetchImpl }).get('/local-market/clusters')).resolves.toMatchObject({ data: { ok: true } });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/local-market/clusters');
    expect(init.headers.get('X-API-Key')).toBe(PK);
    expect(init.headers.has('Authorization')).toBe(false);
  });

  it('sends the configured key together with the session token, on every request (ADR-003 D2)', async () => {
    const fetchImpl = fakeFetch();
    const client = storefrontClient({ baseUrl: 'https://api.example.vn/api', fetchImpl });
    useSessionStore.getState().signIn('token-1');
    await client.get('/me/orders');
    await client.post('/carts', {});
    useSessionStore.getState().signOut();
    await client.get('/local-market/clusters');

    const sent = fetchImpl.mock.calls.map(([url, init]) => [url, init.headers.get('X-API-Key'), init.headers.get('Authorization')]);
    expect(sent).toEqual([
      ['https://api.example.vn/api/me/orders', PK, 'Bearer token-1'],
      ['https://api.example.vn/api/carts', PK, 'Bearer token-1'],
      ['https://api.example.vn/api/local-market/clusters', PK, null],
    ]);
  });

  it('refuses a missing or non-pk_ key before any request, without echoing it', () => {
    for (const publishableKey of [undefined, '', 'pk_', 'sk_3f2c9a1e_secret', 'not-a-key']) {
      let error;
      try {
        createStorefrontApiClient({ publishableKey, fetchImpl: fakeFetch() });
      } catch (caught) {
        error = caught;
      }
      expect(error).toBeInstanceOf(TypeError);
      if (publishableKey?.length > 3) expect(error.message).not.toContain(publishableKey);
    }
    expect(() => createStorefrontApiClient()).toThrow(TypeError);
  });

  it('expires the session on a 401 for the current token', async () => {
    useSessionStore.getState().signIn('token-1');
    const client = storefrontClient({ fetchImpl: fakeFetch(401, JSON.stringify({ data: null, meta: null, errors: [{ code: 'UNAUTHORIZED', message: 'x' }] })) });

    const error = await client.get('/carts/c1').catch((e) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error.kind).toBe(ErrorKind.UNAUTHORIZED);
    expect(useSessionStore.getState().status).toBe(SessionStatus.EXPIRED);
    expect(useSessionStore.getState().accessToken).toBeNull();
  });
});

describe('ApiClientProvider and useApiClient', () => {
  function Probe() {
    return createElement('span', null, typeof useApiClient().get);
  }

  it('gives components the provided client', () => {
    const client = storefrontClient({ fetchImpl: fakeFetch() });
    expect(renderToStaticMarkup(createElement(ApiClientProvider, { client }, createElement(Probe)))).toBe('<span>function</span>');
  });

  it('fails loudly without a provider or without a client', () => {
    expect(() => renderToStaticMarkup(createElement(Probe))).toThrow(/inside <ApiClientProvider>/);
    expect(() => renderToStaticMarkup(createElement(ApiClientProvider, {}, createElement(Probe)))).toThrow(/needs a client/);
  });
});

describe('StorefrontProvider', () => {
  it('provides both the query client and the API client', () => {
    const queryClient = createQueryClient();
    const apiClient = storefrontClient({ fetchImpl: fakeFetch() });
    let seen;
    function Probe() {
      seen = { queryClient: useQueryClient(), apiClient: useApiClient() };
      return null;
    }
    renderToStaticMarkup(createElement(StorefrontProvider, { apiClient, queryClient }, createElement(Probe)));
    expect(seen.queryClient).toBe(queryClient);
    expect(seen.apiClient).toBe(apiClient);
  });

  it('refuses to render without a query client or an API client', () => {
    const apiClient = storefrontClient({ fetchImpl: fakeFetch() });
    expect(() => renderToStaticMarkup(createElement(StorefrontProvider, { apiClient }))).toThrow(/needs a queryClient/);
    expect(() => renderToStaticMarkup(createElement(StorefrontProvider, { queryClient: createQueryClient() }))).toThrow(/needs a client/);
  });
});
