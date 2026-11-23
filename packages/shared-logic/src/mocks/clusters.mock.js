// PROVISIONAL mock of the cluster discovery routes (backend Local Market SAD §8, E19-T04 with ADR-048 D2;
// approved, not built). Field names follow the backend table in camelCase; see clusters/clusters.js.
// Development only: reached through `@mnd-market/shared-logic/mocks` when VITE_USE_MOCKS=true.
// Fictional clusters; the coordinates are public places, not anyone's address.

export const MOCK_CLUSTERS = Object.freeze([
  { id: 'cl_mock_ehome3', code: 'EHOME3', name: 'Ehome 3', ward: 'An Lạc', district: 'Bình Tân', latitude: 10.7445, longitude: 106.614, coverageRadiusM: 1500, salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' },
  { id: 'cl_mock_sunview', code: 'SUNVIEW', name: 'Sunview Town', ward: 'Hiệp Bình Phước', district: 'Thủ Đức', latitude: 10.842, longitude: 106.718, coverageRadiusM: 2000, salesChannelId: 'sc_mock_sunview', regionId: 'reg_mock_vn' },
  { id: 'cl_mock_cityland', code: 'CITYLAND', name: 'Cityland Park Hills', ward: 'Phường 10', district: 'Gò Vấp', latitude: 10.837, longitude: 106.665, coverageRadiusM: 1500, salesChannelId: 'sc_mock_cityland', regionId: 'reg_mock_vn' },
  { id: 'cl_mock_ehome5', code: 'EHOME5', name: 'Ehome 5', ward: 'Tân Thuận Đông', district: 'Quận 7', latitude: 10.756, longitude: 106.74, coverageRadiusM: 1500, salesChannelId: 'sc_mock_ehome5', regionId: 'reg_mock_vn' },
]);

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });

/** Great-circle distance in metres. */
function distanceM(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(6371000 * 2 * Math.asin(Math.sqrt(a)));
}

// Like the backend (ADR-048 D2), cluster routes need the storefront key.
const withKey = (handler) => (request) =>
  /^pk_\S+$/.test(request.headers.get('X-API-Key') ?? '') ? handler(request) : failure(401, 'UNAUTHORIZED', 'A publishable key is required');

/** @param {{ clusters?: readonly object[] }} [options] the data to serve; tests pass their own */
export function clusterRoutes({ clusters = MOCK_CLUSTERS } = {}) {
  return {
    'GET /local-market/clusters': withKey(({ query }) => {
      if (!query.has('lat') && !query.has('lng')) return { body: envelope(clusters) };
      const lat = Number(query.get('lat'));
      const lng = Number(query.get('lng'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return failure(400, 'VALIDATION', 'lat and lng must be numbers');
      const covering = clusters
        .map((c) => ({ ...c, distanceM: distanceM(lat, lng, c.latitude, c.longitude) }))
        .filter((c) => c.distanceM <= c.coverageRadiusM)
        .sort((a, b) => a.distanceM - b.distanceM);
      return { body: envelope(covering) };
    }),
    'GET /local-market/clusters/:clusterId': withKey(({ params }) => {
      const cluster = clusters.find((c) => c.id === params.clusterId);
      return cluster ? { body: envelope(cluster) } : failure(404, 'NOT_FOUND', 'Cluster not found');
    }),
  };
}
