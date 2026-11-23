// buyer-zalo-app entry: check the configuration, then Zalo native storage (or localStorage outside Zalo),
// then render under the Mini App basename (Storefront SAD §3, §5.4). The only file that imports the style entry.
import { createQueryClient, createStorefrontApiClient, initSharedLogic, resolveStorefrontConfig } from '@mnd-market/shared-logic';
import { ConfigurationError } from '@mnd-market/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { App } from './app/App.jsx';
import { routes } from './app/routes.jsx';
import { miniAppBasename, selectStorage } from './platform/zalo.js';
import './styles/main.scss';

// Checked before anything loads: without a usable storefront key the app shows only the configuration
// error, and makes no request (ADR-003 D2). Each value is read by name, so only these two reach the bundle.
const config = resolveStorefrontConfig({
  publishableKey: import.meta.env.VITE_STOREFRONT_PUBLISHABLE_KEY,
  baseUrl: import.meta.env.VITE_API_BASE_URL,
});
const root = createRoot(document.getElementById('app'));

if (!config.ok) {
  root.render(
    <StrictMode>
      <ConfigurationError problem={config.problem} />
    </StrictMode>,
  );
} else {
  initSharedLogic({ storage: selectStorage() }).then(() => {
    root.render(
      <StrictMode>
        <App
          router={createBrowserRouter(routes, { basename: miniAppBasename() })}
          queryClient={createQueryClient()}
          apiClient={createStorefrontApiClient({ baseUrl: config.baseUrl, publishableKey: config.publishableKey })}
        />
      </StrictMode>,
    );
  });
}
