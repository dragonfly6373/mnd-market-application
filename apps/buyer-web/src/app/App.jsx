// Providers and router. main.jsx creates the router and clients; tests pass a memory router and their own.
import { StorefrontProvider } from '@mnd-market/shared-logic';
import { RouterProvider } from 'react-router';

export function App({ router, apiClient, queryClient }) {
  return (
    <StorefrontProvider apiClient={apiClient} queryClient={queryClient}>
      <RouterProvider router={router} />
    </StorefrontProvider>
  );
}
