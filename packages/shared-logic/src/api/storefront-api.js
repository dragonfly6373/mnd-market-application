// The storefront's binding of @mnd-market/api-client to the stores (Storefront SAD §5.4, §9.1). Apps reach
// the backend only through shared-logic (SAD §2), so this is the one place that wires credentials and the
// React context that query hooks read the client from. No DOM code: the context is plain React.
import { createContext, createElement, useContext } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createApiClient } from '@mnd-market/api-client';
import { getSelectedApiKey } from '../stores/cluster-store.js';
import { getAccessToken, useSessionStore } from '../stores/session-store.js';

export { ApiRequestError, ErrorKind } from '@mnd-market/api-client';

/**
 * The app's single API client: the selected cluster's publishable key, the in-memory session token, and
 * session expiry on a 401 for that token.
 * @param {object} [options]
 * @param {string} [options.baseUrl] defaults to '/api' (the dev proxy and the hosting rewrite)
 * @param {typeof fetch} [options.fetchImpl] for tests and provisional mocks
 */
export function createStorefrontApiClient({ baseUrl = '/api', fetchImpl } = {}) {
  return createApiClient({
    baseUrl,
    fetchImpl,
    getApiKey: getSelectedApiKey,
    getAccessToken,
    onUnauthorized: ({ accessToken }) => useSessionStore.getState().expireSession(accessToken),
  });
}

const ApiClientContext = createContext(null);

/** Provides the client to `useApiClient()`. Each app renders it once, around its router. */
export function ApiClientProvider({ client, children }) {
  if (!client) throw new TypeError('ApiClientProvider needs a client from createStorefrontApiClient()');
  return createElement(ApiClientContext.Provider, { value: client }, children);
}

/** The client from the nearest ApiClientProvider. Throws when there is none, so a missing provider fails loudly. */
export function useApiClient() {
  const client = useContext(ApiClientContext);
  if (!client) throw new Error('useApiClient() must be used inside <ApiClientProvider>');
  return client;
}

/**
 * Everything an app renders once around its router: the query client from createQueryClient() and the
 * API client from createStorefrontApiClient(). Apps use this instead of importing either library.
 */
export function StorefrontProvider({ apiClient, queryClient, children }) {
  if (!queryClient) throw new TypeError('StorefrontProvider needs a queryClient from createQueryClient()');
  return createElement(QueryClientProvider, { client: queryClient }, createElement(ApiClientProvider, { client: apiClient }, children));
}
