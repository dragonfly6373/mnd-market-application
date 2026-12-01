// Mock of the cluster discovery routes (backend Local Market SAD §8; built by E19-T04 with ADR-048 D2,
// approved 2026-11-26). A cluster has the built fields `{ id, code, name, province, district, ward,
// addressLine, latitude, longitude, coverageRadiusM, salesChannelId, regionId }`, plus `distanceM` when
// located; the detail adds `adjacent` (the other clusters within its radius plus 2 km, no distance). See
// clusters/clusters.js. `POST /local-market/clusters/nearby` is built (backend ADR-054; E02-T28 and E19-T12; not
// deployed to mnd-dev), for the Mini App (E02-T15, aligned by E02-T34).
// Development only: reached through `@mnd-market/shared-logic/mocks` when VITE_USE_MOCKS=true.
// Fictional clusters; the coordinates are public places, not anyone's address.

export const MOCK_CLUSTERS = Object.freeze([
  { id: 'cl_mock_ehome3', code: 'EHOME3', name: 'Ehome 3', province: 'Hồ Chí Minh', district: 'Bình Tân', ward: 'An Lạc', addressLine: 'Đường số 1', latitude: 10.7445, longitude: 106.614, coverageRadiusM: 1500, salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' },
  { id: 'cl_mock_sunview', code: 'SUNVIEW', name: 'Sunview Town', province: 'Hồ Chí Minh', district: 'Thủ Đức', ward: 'Hiệp Bình Phước', addressLine: 'Đường Gò Dưa', latitude: 10.842, longitude: 106.718, coverageRadiusM: 2000, salesChannelId: 'sc_mock_sunview', regionId: 'reg_mock_vn' },
  { id: 'cl_mock_cityland', code: 'CITYLAND', name: 'Cityland Park Hills', province: 'Hồ Chí Minh', district: 'Gò Vấp', ward: 'Phường 10', addressLine: 'Đường Phan Văn Trị', latitude: 10.837, longitude: 106.665, coverageRadiusM: 1500, salesChannelId: 'sc_mock_cityland', regionId: 'reg_mock_vn' },
  { id: 'cl_mock_ehome5', code: 'EHOME5', name: 'Ehome 5', province: 'Hồ Chí Minh', district: 'Quận 7', ward: 'Tân Thuận Đông', addressLine: 'Đường Huỳnh Tấn Phát', latitude: 10.756, longitude: 106.74, coverageRadiusM: 1500, salesChannelId: 'sc_mock_ehome5', regionId: 'reg_mock_vn' },
]);

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message, reason) => ({ status, body: { data: null, meta: null, errors: [{ code, message, ...(reason ? { reason } : {}) }] } });

// Tests also serve malformed clusters, which the client must drop.
const nameOf = (cluster) => (typeof cluster?.name === 'string' ? cluster.name : '');

/** Great-circle distance in metres. */
function distanceM(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(6371000 * 2 * Math.asin(Math.sqrt(a)));
}

/** The clusters whose coverage includes the point, nearest first, each with its `distanceM`. */
function coveringClusters(clusters, lat, lng) {
  return clusters
    .map((c) => ({ ...c, distanceM: distanceM(lat, lng, c.latitude, c.longitude) }))
    .filter((c) => c.distanceM <= c.coverageRadiusM)
    .sort((a, b) => a.distanceM - b.distanceM);
}

/**
 * PROVISIONAL until backend E19-T12 (ADR-054, accepted, not built): what the backend's Zalo conversion
 * (E02-T28) would answer for each fictional location token. A token is single-use in Zalo; the mock does not
 * track that, so tests can repeat a token. An unknown token is refused, as Zalo would refuse it.
 */
export const MOCK_ZALO_LOCATIONS = Object.freeze({
  // A public place inside Ehome 3's coverage.
  zloc_mock_ehome3: { lat: 10.7446, lng: 106.6139 },
  // Central Hà Nội: no mock cluster covers it.
  zloc_mock_far: { lat: 21.0285, lng: 105.8542 },
  zloc_mock_expired: 'invalid',
  zloc_mock_down: 'unavailable',
});

const NEARBY_FIELDS = ['zaloAccessToken', 'zaloLocationToken'];
// Built (E19-T12): the same clusters as `?lat=&lng=` in the same order, without `distanceM`, so the response never
// says how far the buyer is. Each cluster keeps its own (public) latitude and longitude; the buyer's position is
// never returned.
const NEARBY_HIDDEN = new Set(['distanceM']);

// Like the backend (ADR-048 D2), cluster routes need the storefront key.
const withKey = (handler) => (request) =>
  /^pk_\S+$/.test(request.headers.get('X-API-Key') ?? '') ? handler(request) : failure(401, 'UNAUTHORIZED', 'A publishable key is required');

/** @param {{ clusters?: readonly object[] }} [options] the data to serve; tests pass their own */
export function clusterRoutes({ clusters = MOCK_CLUSTERS } = {}) {
  return {
    'GET /local-market/clusters': withKey(({ query }) => {
      // Without a position: ordered by name (E19-T04).
      if (!query.has('lat') && !query.has('lng')) return { body: envelope([...clusters].sort((a, b) => nameOf(a).localeCompare(nameOf(b)))) };
      // Both are required and in range, otherwise `400` (E19-T04).
      const lat = query.has('lat') && query.has('lng') ? Number(query.get('lat')) : NaN;
      const lng = query.has('lat') && query.has('lng') ? Number(query.get('lng')) : NaN;
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return failure(400, 'VALIDATION', 'lat and lng must be given together, in range');
      return { body: envelope(coveringClusters(clusters, lat, lng)) };
    }),
    // ADR-054 D1, D5: both tokens in the body; the `?lat=&lng=` list without distance or coordinates.
    'POST /local-market/clusters/nearby': withKey(({ body }) => {
      const invalid = NEARBY_FIELDS.filter((field) => typeof body?.[field] !== 'string' || body[field].trim() === '' || body[field].length > 4096);
      if (invalid.length > 0) {
        return { status: 400, body: { data: null, meta: null, errors: invalid.map((field) => ({ code: 'VALIDATION', message: 'must be a non-blank string of at most 4096 characters', field })) } };
      }
      const location = Object.hasOwn(MOCK_ZALO_LOCATIONS, body.zaloLocationToken) ? MOCK_ZALO_LOCATIONS[body.zaloLocationToken] : 'invalid';
      if (location === 'unavailable') return failure(503, 'SERVICE_UNAVAILABLE', 'LOCATION_UNAVAILABLE', 'LOCATION_UNAVAILABLE');
      if (location === 'invalid') return failure(422, 'VALIDATION_ERROR', 'LOCATION_TOKEN_INVALID', 'LOCATION_TOKEN_INVALID');
      const nearby = coveringClusters(clusters, location.lat, location.lng).map((cluster) =>
        Object.fromEntries(Object.entries(cluster).filter(([key]) => !NEARBY_HIDDEN.has(key))),
      );
      return { body: envelope(nearby) };
    }),
    'GET /local-market/clusters/:clusterId': withKey(({ params }) => {
      const cluster = clusters.find((c) => c.id === params.clusterId);
      if (!cluster) return failure(404, 'NOT_FOUND', 'Cluster not found');
      const adjacent = clusters.filter(
        (c) => c.id !== cluster.id && distanceM(cluster.latitude, cluster.longitude, c.latitude, c.longitude) <= cluster.coverageRadiusM + 2000,
      );
      return { body: envelope({ ...cluster, adjacent }) };
    }),
  };
}
