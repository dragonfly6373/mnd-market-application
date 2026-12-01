// Mock of the public stall profile `GET /local-market/stalls/{stallId}` and `GET /local-market/stalls?storeId=`
// (backend Local Market SAD §8; built by E19-T04, approved 2026-11-26), for development without a backend.
// The shape follows the built profile `{ id, storeId, clusterId, name, locationLabel, fulfillmentModes,
// todayHours, operatingNow }`; see stalls/stalls.js toStallProfile(). As backend ADR-067 D1–D2: `todayHours`
// is `"HH:mm:ss"`, and `locationLabel` is block then unit joined with ", ". "Operating now" uses the stall's
// default hours (Local Market SAD §5, fees off).
// `dineIn` and `deliveryNote` follow backend ADR-062 D3 (built by E19-T14): a stall without the setting has
// `{ available: false, seats: null }`, and the note is `null` while the stall does not offer self-delivery,
// even when one is stored.
import { toMarketTime } from '../utils/time-slot.js';
import { MOCK_STALLS, isOpen } from './listings.mock.js';

// `photos` follows backend ADR-063 D10 and ADR-064 D6 (built by E19-T15, E19-T16): approved photos only, in the
// stall's order; `url`, `width`, `height` are the 800 rendition and `sizes` lists 800 and 1600, at
// `<store.media.public-base-url>/local-market/stall-photos/{photoId}/{size}`. The image host is one fixed origin
// per environment. This one does not exist: browser checks answer it with fixture images, and a development
// build with mocks shows the alt text.
export const MOCK_PHOTO_ORIGIN = 'https://media.mock.mnd-market.test';
export const MOCK_STALL_PHOTOS = Object.freeze({
  stl_mock_morning: [
    { id: '6f1c2a40-8d1e-4b7a-9c35-2e7f0a1b9d01', caption: 'Quầy bánh mì buổi sáng', width: 800, height: 600 },
    { id: '6f1c2a40-8d1e-4b7a-9c35-2e7f0a1b9d02', caption: null, width: 600, height: 800 },
    { id: '6f1c2a40-8d1e-4b7a-9c35-2e7f0a1b9d03', caption: 'Bàn ghế trước kiot', width: 800, height: 600 },
  ],
  stl_mock_lunch: [{ id: '6f1c2a40-8d1e-4b7a-9c35-2e7f0a1b9d04', caption: 'Khay cơm phần', width: 800, height: 600 }],
});

const photoUrl = (id, size) => `${MOCK_PHOTO_ORIGIN}/local-market/stall-photos/${id}/${size}`;
function toMockPhoto({ id, caption, width, height }) {
  const large = { width: width * 2, height: height * 2, url: photoUrl(id, 1600) };
  const main = { width, height, url: photoUrl(id, 800) };
  return { id, caption, ...main, sizes: [main, large] };
}

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });
const withKey = (handler) => (request) =>
  /^pk_\S+$/.test(request.headers.get('X-API-Key') ?? '') ? handler(request) : failure(401, 'UNAUTHORIZED', 'A publishable key is required');

/**
 * The profile as the backend would return it; `contact` only for a stall that opted in (ADR-048 D10; PROVISIONAL
 * until backend E19-T11): `stl_mock_evening`, with a fictional ID, read by E02-T11.
 */
export function toMockStallProfile(stall, at) {
  return {
    id: stall.id,
    storeId: stall.storeId,
    clusterId: stall.clusterId,
    name: stall.name,
    locationLabel: [stall.block, stall.unit].filter(Boolean).join(', '),
    fulfillmentModes: stall.modes,
    todayHours: { opening: `${stall.opens}:00`, closing: `${stall.closes}:00` },
    operatingNow: isOpen(stall, at),
    dineIn: stall.dineIn ?? { available: false, seats: null },
    deliveryNote: stall.modes.includes('SELF_DELIVERY') ? (stall.deliveryNote ?? null) : null,
    photos: (MOCK_STALL_PHOTOS[stall.id] ?? []).map(toMockPhoto),
    ...(stall.zaloUserId ? { contact: { channel: 'zalo', zaloUserId: stall.zaloUserId, url: null } } : {}),
  };
}

/**
 * @param {{ stalls?: readonly object[], now?: () => Date }} [options] `now` is the server clock; browser
 *   checks pass the page's fixed time, since the mock runs outside the page
 */
export function stallRoutes({ stalls = MOCK_STALLS, now = () => new Date() } = {}) {
  return {
    // By store, for a buyer's order (E19-T04; backend ADR-048 D9): `400` without `storeId`, `404` for a store that is not a stall.
    'GET /local-market/stalls': withKey(({ query }) => {
      const storeId = query.get('storeId');
      if (!storeId) return failure(400, 'VALIDATION', 'storeId is required');
      const stall = stalls.find((s) => s.storeId === storeId);
      return stall ? { body: envelope(toMockStallProfile(stall, toMarketTime(now()))) } : failure(404, 'NOT_FOUND', 'Stall not found');
    }),
    'GET /local-market/stalls/:stallId': withKey(({ params }) => {
      const stall = stalls.find((s) => s.id === params.stallId);
      return stall ? { body: envelope(toMockStallProfile(stall, toMarketTime(now()))) } : failure(404, 'NOT_FOUND', 'Stall not found');
    }),
  };
}
