// Providers and router. main.jsx creates the router and clients; tests pass a memory router, their own clients,
// and a fake Zalo binding.
import { StorefrontProvider } from '@mnd-market/shared-logic';
import { RouterProvider } from 'react-router';
import { ZaloProvider } from './zalo.js';

/** `zalo` is the Zalo binding (sign-in, QR save): the real zmp-sdk one by default, a fake in tests. */
export function App({ router, apiClient, queryClient, zalo }) {
  return (
    <StorefrontProvider apiClient={apiClient} queryClient={queryClient}>
      <ZaloProvider binding={zalo}>
        <RouterProvider router={router} />
      </ZaloProvider>
    </StorefrontProvider>
  );
}
