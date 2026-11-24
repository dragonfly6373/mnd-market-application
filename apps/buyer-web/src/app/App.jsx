// Providers and router. main.jsx creates the router, the clients, and the sign-in binding (ADR-004); tests
// pass a memory router and their own. Without a binding, sign-in is unavailable.
import { StorefrontProvider } from '@mnd-market/shared-logic';
import { RouterProvider } from 'react-router';
import { SignInProvider } from './sign-in.js';

export function App({ router, apiClient, queryClient, signIn, callbackUrl }) {
  return (
    <StorefrontProvider apiClient={apiClient} queryClient={queryClient}>
      <SignInProvider binding={signIn} callbackUrl={callbackUrl}>
        <RouterProvider router={router} />
      </SignInProvider>
    </StorefrontProvider>
  );
}
