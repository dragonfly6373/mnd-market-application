// PROVISIONAL mock of the public stall profile `GET /local-market/stalls/{stallId}` (backend Local Market
// SAD §8; E19-T04, approved, not built), with `clusterId` as requested in MARKET-REQ-2026-11-23-stall-products
// (R8). Field names follow the backend table in camelCase; see stalls/stalls.js toStallProfile().
// "Operating now" uses the stall's default hours (Local Market SAD §5, fees off).
import { toMarketTime } from '../utils/time-slot.js';
import { MOCK_STALLS, isOpen } from './listings.mock.js';

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });
const withKey = (handler) => (request) =>
  /^pk_\S+$/.test(request.headers.get('X-API-Key') ?? '') ? handler(request) : failure(401, 'UNAUTHORIZED', 'A publishable key is required');

/** The profile as the backend would return it; `contact` only for a stall that opted in (ADR-048 D10). */
export function toMockStallProfile(stall, at) {
  return {
    id: stall.id,
    storeId: stall.storeId,
    clusterId: stall.clusterId,
    displayName: stall.name,
    buildingBlock: stall.block,
    unitLabel: stall.unit,
    fulfillmentModes: stall.modes,
    todayHours: { opening: stall.opens, closing: stall.closes },
    operatingNow: isOpen(stall, at),
    ...(stall.zaloUserId ? { contact: { channel: 'zalo', zaloUserId: stall.zaloUserId, url: null } } : {}),
  };
}

/**
 * @param {{ stalls?: readonly object[], now?: () => Date }} [options] `now` is the server clock; browser
 *   checks pass the page's fixed time, since the mock runs outside the page
 */
export function stallRoutes({ stalls = MOCK_STALLS, now = () => new Date() } = {}) {
  return {
    'GET /local-market/stalls/:stallId': withKey(({ params }) => {
      const stall = stalls.find((s) => s.id === params.stallId);
      return stall ? { body: envelope(toMockStallProfile(stall, toMarketTime(now()))) } : failure(404, 'NOT_FOUND', 'Stall not found');
    }),
  };
}
