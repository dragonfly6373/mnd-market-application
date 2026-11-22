import { ApiRequestError } from '@mnd-market/api-client';
import { describe, expect, it, vi } from 'vitest';
import { MAX_QUERY_RETRIES, createQueryClient, shouldRetryQuery } from './query-client.js';
import { createQueryKeys } from './query-keys.js';

const apiError = (status) => new ApiRequestError({ status });
const abortError = () => new DOMException('The operation was aborted.', 'AbortError');

async function attemptsFor(error, run = 'query') {
  const client = createQueryClient({ queries: { retryDelay: 0 }, mutations: { retryDelay: 0 } });
  const fn = vi.fn(async () => {
    throw error;
  });
  if (run === 'query') {
    await expect(client.fetchQuery({ queryKey: ['t', Math.random()], queryFn: fn })).rejects.toBe(error);
  } else {
    await expect(client.getMutationCache().build(client, { mutationFn: fn }).execute()).rejects.toBe(error);
  }
  client.clear();
  return fn.mock.calls.length;
}

describe('createQueryClient retries', () => {
  it.each([
    ['a 503', apiError(503), 1 + MAX_QUERY_RETRIES],
    ['a 500', apiError(500), 1 + MAX_QUERY_RETRIES],
    ['no response', apiError(0), 1 + MAX_QUERY_RETRIES],
    ['a 404', apiError(404), 1],
    ['a 400', apiError(400), 1],
    ['a 429', apiError(429), 1],
    ['an unreadable 200 (server kind, status 200)', new ApiRequestError({ status: 200, kind: 'server' }), 1],
    ['an abort', abortError(), 1],
  ])('makes the right number of attempts for %s', async (_label, error, expected) => {
    expect(await attemptsFor(error)).toBe(expected);
  });

  it('never retries a mutation, even when asked to', async () => {
    expect(await attemptsFor(apiError(503), 'mutation')).toBe(1);
    const client = createQueryClient({ mutations: { retry: 5 } });
    expect(client.getDefaultOptions().mutations.retry).toBe(false);
  });

  it('caps retries at two', () => {
    expect(shouldRetryQuery(1, apiError(503))).toBe(true);
    expect(shouldRetryQuery(2, apiError(503))).toBe(false);
  });
});

describe('createQueryKeys', () => {
  it('builds hierarchical keys that prefix-match for invalidation', () => {
    const keys = createQueryKeys('listing');
    expect(keys.all).toEqual(['listing']);
    expect(keys.lists()).toEqual(['listing', 'list']);
    expect(keys.list({ clusterId: 'cl_1', q: 'bánh' })).toEqual(['listing', 'list', { clusterId: 'cl_1', q: 'bánh' }]);
    expect(keys.details()).toEqual(['listing', 'detail']);
    expect(keys.detail('p_1')).toEqual(['listing', 'detail', 'p_1']);
    expect(keys.list().slice(0, 2)).toEqual(keys.lists());
  });

  it('rejects an empty domain', () => {
    expect(() => createQueryKeys('')).toThrow(TypeError);
  });
});
