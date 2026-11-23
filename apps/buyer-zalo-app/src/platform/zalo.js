// Zalo platform bindings (Storefront SAD §2, §3). Everything that depends on running inside Zalo lives here.
import { nativeStorage } from 'zmp-sdk/apis';

// The Zalo environments, besides a production build, that serve the app under /zapps/<APP_ID>
// (the same rule as zmp-ui's ZMPRouter, which this app does not use: ADR-001 D12).
const ZALO_ENVS = new Set(['DEVELOPMENT', 'TESTING', 'TESTING_LOCAL']);

/**
 * The router basename. Zalo serves the Mini App under `/zapps/<APP_ID>` and sets `window.APP_ID`; a local
 * `vite` dev server serves it at the root (or `window.BASE_PATH` when set).
 * @param {object} [context] defaults to the build mode and the current window
 */
export function miniAppBasename({
  isProduction = import.meta.env.PROD,
  search = window.location.search,
  appId = window.APP_ID,
  basePath = window.BASE_PATH,
} = {}) {
  const env = new URLSearchParams(search).get('env');
  if ((isProduction || ZALO_ENVS.has(env)) && appId) return `/zapps/${encodeURIComponent(String(appId))}`;
  return typeof basePath === 'string' ? basePath : '';
}

/**
 * The storage for initSharedLogic(): Zalo's native storage inside Zalo, else undefined so shared-logic uses
 * the browser's localStorage. zmp-sdk throws for its APIs outside Zalo, so a probe decides.
 */
export function selectStorage(native = nativeStorage) {
  try {
    native.getStorageInfo();
    return native;
  } catch {
    return undefined;
  }
}
