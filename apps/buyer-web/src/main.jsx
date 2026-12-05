// buyer-web entry: check the configuration, load the persisted cluster and cart pointers, apply the main
// stylesheet, then render over the first-paint shell (Storefront SAD §5.4, ADR-010). The only file that
// imports the style entry.
import { createIamWebRenewal, createQueryClient, createStorefrontApiClient, initSharedLogic, isIamSignInOn, resolveSignInConfig, resolveStorefrontConfig } from '@mnd-market/shared-logic';
import { ConfigurationError } from '@mnd-market/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { App } from './app/App.jsx';
import { applyAppStyles } from './app/app-styles.js';
import { routes } from './app/routes.jsx';
import { UNAVAILABLE_SIGN_IN, createOidcSignIn, takeCallbackUrl } from './platform/oidc.js';
import './styles/main.scss';

// Checked before anything loads: without a usable storefront key the app shows only the configuration
// error, and makes no request (ADR-003 D2). Each value is read by name, so only these two reach the bundle.
const config = resolveStorefrontConfig({
  publishableKey: import.meta.env.VITE_STOREFRONT_PUBLISHABLE_KEY,
  baseUrl: import.meta.env.VITE_API_BASE_URL,
});
// Sign-in is optional per environment (ADR-004 D2). The redirect's `code` and `state` leave the address bar
// before anything renders (D4); stale request state from an abandoned sign-in is cleared.
const signInConfig = resolveSignInConfig({ issuer: import.meta.env.VITE_OIDC_ISSUER, clientId: import.meta.env.VITE_OIDC_CLIENT_ID });
const iamOn = signInConfig.available && isIamSignInOn(import.meta.env.VITE_IAM_SIGN_IN);
// IAM path only (ADR-036 D3): renew the access token with the market-web refresh token, kept in memory. OFF: none.
const renewal = iamOn ? createIamWebRenewal({ tokenUrl: `${signInConfig.issuer}/oauth2/token`, clientId: signInConfig.clientId }) : null;
const signIn = signInConfig.available ? createOidcSignIn(signInConfig, { iamAccessToken: iamOn, renewal }) : UNAVAILABLE_SIGN_IN;
const callbackUrl = takeCallbackUrl();
if (!callbackUrl) signIn.clearStale();

// Development only: the mock backend (Storefront SAD §9), for routes that are not built and for working
// without a backend. In a production build `import.meta.env.DEV` is false, so this branch and its import
// are removed.
function loadFetch(baseUrl) {
  if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
    return import('@mnd-market/shared-logic/mocks').then(({ createStorefrontMockFetch }) => createStorefrontMockFetch({ baseUrl }));
  }
  return Promise.resolve(undefined);
}

const root = createRoot(document.getElementById('root'));

// The shell in index.html stays on screen until the main stylesheet applies (ADR-010 D3).
const styles = applyAppStyles();

if (!config.ok) {
  styles.then(() =>
    root.render(
      <StrictMode>
        <ConfigurationError problem={config.problem} />
      </StrictMode>,
    ),
  );
} else {
  Promise.all([initSharedLogic(), loadFetch(config.baseUrl), styles]).then(([, fetchImpl]) => {
    root.render(
      <StrictMode>
        <App
          router={createBrowserRouter(routes)}
          queryClient={createQueryClient()}
          apiClient={createStorefrontApiClient({ baseUrl: config.baseUrl, publishableKey: config.publishableKey, fetchImpl, renewAccessToken: renewal ? renewal.renewAfterUnauthorized : undefined })}
          signIn={signIn}
          callbackUrl={callbackUrl}
        />
      </StrictMode>,
    );
  });
}
