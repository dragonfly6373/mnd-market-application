// buyer-web entry: load the persisted cluster and cart pointers, then render (Storefront SAD §5.4).
// The only file that imports the style entry.
import { createQueryClient, createStorefrontApiClient, initSharedLogic } from '@mnd-market/shared-logic';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { App } from './app/App.jsx';
import { routes } from './app/routes.jsx';
import './styles/main.scss';

initSharedLogic().then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App
        router={createBrowserRouter(routes)}
        queryClient={createQueryClient()}
        apiClient={createStorefrontApiClient({ baseUrl: import.meta.env.VITE_API_BASE_URL || undefined })}
      />
    </StrictMode>,
  );
});
