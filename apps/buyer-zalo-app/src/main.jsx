// buyer-zalo-app entry: Zalo native storage (or localStorage outside Zalo), then render under the Mini App
// basename (Storefront SAD §3, §5.4). The only file that imports the style entry.
import { createQueryClient, createStorefrontApiClient, initSharedLogic } from '@mnd-market/shared-logic';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { App } from './app/App.jsx';
import { routes } from './app/routes.jsx';
import { miniAppBasename, selectStorage } from './platform/zalo.js';
import './styles/main.scss';

initSharedLogic({ storage: selectStorage() }).then(() => {
  createRoot(document.getElementById('app')).render(
    <StrictMode>
      <App
        router={createBrowserRouter(routes, { basename: miniAppBasename() })}
        queryClient={createQueryClient()}
        apiClient={createStorefrontApiClient({ baseUrl: import.meta.env.VITE_API_BASE_URL || undefined })}
      />
    </StrictMode>,
  );
});
