// Development-only provisional backend (Storefront SAD §9). Apps import this entry only behind
// `import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true'`, as a dynamic import, so production
// builds never contain it. Each route module is a `*.mock.js` file for a contract that is not built yet.
import { createMockFetch } from '@mnd-market/api-client/mock-fetch';
import { MOCK_CLUSTERS, clusterRoutes } from './clusters.mock.js';
import { listingRoutes } from './listings.mock.js';

export { MOCK_CLUSTERS, clusterRoutes } from './clusters.mock.js';
export { MOCK_CATEGORIES, listingRoutes, fold } from './listings.mock.js';

/** A fetch that answers the provisional routes, for createStorefrontApiClient({ fetchImpl }). */
export function createStorefrontMockFetch({ baseUrl = '/api', clusters = MOCK_CLUSTERS, categories } = {}) {
  return createMockFetch({ baseUrl, routes: { ...clusterRoutes({ clusters }), ...listingRoutes({ clusters, categories }) } });
}
