import { useQueryClient } from '@tanstack/react-query';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../query/query-client.js';
import { useClusterStore } from '../stores/cluster-store.js';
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
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

describe('createStorefrontApiClient', () => {
  it('sends the selected cluster key and the session token to the base URL', async () => {
    useClusterStore.getState().selectCluster({ id: 'cl_1', name: 'Chợ Ehome3', publishableKey: PK });
    useSessionStore.getState().signIn('token-1');
    const fetchImpl = fakeFetch();
    const client = createStorefrontApiClient({ baseUrl: '/api', fetchImpl });

    await expect(client.get('/local-market/clusters')).resolves.toMatchObject({ data: { ok: true } });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/local-market/clusters');
    expect(init.headers.get('X-API-Key')).toBe(PK);
    expect(init.headers.get('Authorization')).toBe('Bearer token-1');
  });

  it('sends no credentials when no cluster is selected and nobody is signed in', async () => {
    const fetchImpl = fakeFetch();
    await createStorefrontApiClient({ fetchImpl }).get('/local-market/clusters');
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/local-market/clusters');
    expect(init.headers.has('X-API-Key')).toBe(false);
    expect(init.headers.has('Authorization')).toBe(false);
  });

  it('expires the session on a 401 for the current token', async () => {
    useSessionStore.getState().signIn('token-1');
    const client = createStorefrontApiClient({ fetchImpl: fakeFetch(401, JSON.stringify({ data: null, meta: null, errors: [{ code: 'UNAUTHORIZED', message: 'x' }] })) });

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
    const client = createStorefrontApiClient({ fetchImpl: fakeFetch() });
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
    const apiClient = createStorefrontApiClient({ fetchImpl: fakeFetch() });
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
    const apiClient = createStorefrontApiClient({ fetchImpl: fakeFetch() });
    expect(() => renderToStaticMarkup(createElement(StorefrontProvider, { apiClient }))).toThrow(/needs a queryClient/);
    expect(() => renderToStaticMarkup(createElement(StorefrontProvider, { queryClient: createQueryClient() }))).toThrow(/needs a client/);
  });
});
