// TanStack Query defaults for server state (ADR-001 D5, Storefront SAD §5.2).
import { ErrorKind } from '@mnd-market/api-client';
import { QueryClient } from '@tanstack/react-query';

export const MAX_QUERY_RETRIES = 2;

/** Retries a query only on no response or a 5xx, at most twice; never after an abort or a 4xx. */
export function shouldRetryQuery(failureCount, error) {
  if (failureCount >= MAX_QUERY_RETRIES || error?.name === 'AbortError') return false;
  return error?.kind === ErrorKind.NETWORK || (error?.kind === ErrorKind.SERVER && error.status >= 500);
}

/**
 * @param {object} [overrides] merged into the defaults, e.g. `{ queries: { retryDelay: 0 } }` in tests
 * @param {object} [overrides.queries]
 * @param {object} [overrides.mutations]
 */
export function createQueryClient({ queries, mutations } = {}) {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetryQuery, ...queries },
      mutations: { ...mutations, retry: false },
    },
  });
}
