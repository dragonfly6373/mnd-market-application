import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from './client.js';
import { ErrorKind } from './errors.js';
import { createMockFetch, selectFetch } from './mock-fetch.js';

const ok = (data, meta = null) => ({ status: 200, body: { data, meta, errors: [] } });

describe('createMockFetch', () => {
  it('serves a matching route through the real client, with path params, query, and body', async () => {
    const handler = vi.fn(({ params, query, body }) => ok({ params, q: query.get('q'), body }));
    const mockFetch = createMockFetch({ routes: { 'POST /clusters/:clusterId/things': handler } });
    const client = createApiClient({ fetchImpl: mockFetch });

    const result = await client.post('/clusters/cl%201/things', { n: 1 }, { query: { q: 'bánh' } });

    expect(result).toEqual({ data: { params: { clusterId: 'cl 1' }, q: 'bánh', body: { n: 1 } }, meta: null });
    expect(mockFetch.isMock).toBe(true);
  });

  it('answers an unknown route with a 404 the client reports as not-found', async () => {
    const client = createApiClient({ fetchImpl: createMockFetch({ routes: {} }) });
    await expect(client.get('/nowhere')).rejects.toMatchObject({ kind: ErrorKind.NOT_FOUND, status: 404 });
  });

  it('does not match another method on the same path', async () => {
    const client = createApiClient({ fetchImpl: createMockFetch({ routes: { 'GET /x': () => ok(1) } }) });
    await expect(client.post('/x', {})).rejects.toMatchObject({ kind: ErrorKind.NOT_FOUND });
  });

  it('honours an aborted signal', async () => {
    const client = createApiClient({ fetchImpl: createMockFetch({ routes: { 'GET /x': () => ok(1) } }) });
    const controller = new AbortController();
    controller.abort();
    await expect(client.get('/x', { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('rejects a malformed route key', () => {
    expect(() => createMockFetch({ routes: { 'x': () => ok(1) } })).toThrow(/GET \/path/);
  });
});

describe('selectFetch', () => {
  const realFetch = vi.fn();
  const mockFetch = createMockFetch({ routes: {} });

  it.each([undefined, false, 'true', 1, null])('uses the real fetch when useMocks is %s', (useMocks) => {
    expect(selectFetch({ useMocks, mockFetch, fetchImpl: realFetch })).toBe(realFetch);
  });

  it('uses the mock only when useMocks is exactly true', () => {
    expect(selectFetch({ useMocks: true, mockFetch, fetchImpl: realFetch })).toBe(mockFetch);
  });

  it('fails loudly when mocks are on but no mock was given', () => {
    expect(() => selectFetch({ useMocks: true, fetchImpl: realFetch })).toThrow(/no mock fetch/);
  });
});
