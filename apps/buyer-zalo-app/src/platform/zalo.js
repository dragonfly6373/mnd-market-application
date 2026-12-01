// Zalo platform bindings (Storefront SAD §2, §3). Everything that depends on running inside Zalo lives here.
import { getAccessToken, getLocation, getPhoneNumber, nativeStorage, openChat, saveImageToGallery } from 'zmp-sdk/apis';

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

// zmp-sdk's code for a declined permission prompt (its RESPONSE_CODE.USER_DENIED; the native -1 of GET_LOCATION
// is mapped to it). Zalo remembers the answer, so asking again fails at once.
const USER_DENIED = -2002;

/**
 * A location token for the nearby clusters (ADR-054; Zalo reference §3A), asked only after the buyer taps.
 * Resolves to the token, or null when Zalo gives none (it returns "" outside the Zalo app and in its development
 * environment). Rejects with `{ denied: true }` when the buyer declines, and with Zalo's error otherwise. The
 * token is passed straight on and never kept or logged.
 */
export async function readLocationToken(getLocationImpl = getLocation) {
  let result;
  try {
    result = await getLocationImpl();
  } catch (error) {
    if (error?.code === USER_DENIED) throw { denied: true };
    throw error;
  }
  return typeof result?.token === 'string' && result.token !== '' ? result.token : null;
}

const dataUrlOf = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/**
 * What the app asks of Zalo, for pages through useZalo() (tests pass a fake):
 * - the Zalo half of sign-in, for shared-logic's signInWithZalo() (ADR-012; Zalo reference §2, §3). The tokens
 *   are passed straight on and never kept. `getPhoneToken()` shows Zalo's consent sheet; it resolves to null
 *   when Zalo gives no token (outside Zalo), and rejects when the buyer declines;
 * - `saveImage(blob)`: the VietQR PNG into the phone's gallery (ADR-007 D4: "the Mini App's save goes
 *   through ZMP");
 * - `openChat(zaloUserId, message)`: a 1-on-1 chat with a stall's seller (ADR-003 D6; Zalo reference §4). The
 *   app-scoped ID is passed straight on and never kept or logged; an empty message is left out. Rejects outside
 *   Zalo;
 * - `getLocationToken()`: see readLocationToken(), for shared-logic's locateNearbyClusters() (E02-T15).
 */
export const zaloBinding = Object.freeze({
  getAccessToken: () => getAccessToken(),
  async getPhoneToken() {
    const result = await getPhoneNumber();
    return typeof result?.token === 'string' && result.token !== '' ? result.token : null;
  },
  async saveImage(blob) {
    await saveImageToGallery({ imageBase64Data: await dataUrlOf(blob) });
  },
  async openChat(zaloUserId, message = '') {
    await openChat({ type: 'user', id: zaloUserId, ...(message ? { message } : {}) });
  },
  getLocationToken: () => readLocationToken(),
});
