// Mock of the cluster discovery routes (backend Local Market SAD §8; built by E19-T04 with ADR-048 D2,
// approved 2026-11-26). A cluster has the built fields `{ id, code, name, province, district, ward,
// addressLine, latitude, longitude, coverageRadiusM, salesChannelId, regionId }`, plus `distanceM` when
// located; the detail adds `adjacent` (the other clusters within its radius plus 2 km, no distance). See
// clusters/clusters.js.
// Development only: reached through `@mnd-market/shared-logic/mocks` when VITE_USE_MOCKS=true.
// Fictional clusters; the coordinates are public places, not anyone's address.

export const MOCK_CLUSTERS = Object.freeze([
  { id: 'cl_mock_ehome3', code: 'EHOME3', name: 'Ehome 3', province: 'Hồ Chí Minh', district: 'Bình Tân', ward: 'An Lạc', addressLine: 'Đường số 1', latitude: 10.7445, longitude: 106.614, coverageRadiusM: 1500, salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' },
  { id: 'cl_mock_sunview', code: 'SUNVIEW', name: 'Sunview Town', province: 'Hồ Chí Minh', district: 'Thủ Đức', ward: 'Hiệp Bình Phước', addressLine: 'Đường Gò Dưa', latitude: 10.842, longitude: 106.718, coverageRadiusM: 2000, salesChannelId: 'sc_mock_sunview', regionId: 'reg_mock_vn' },
  { id: 'cl_mock_cityland', code: 'CITYLAND', name: 'Cityland Park Hills', province: 'Hồ Chí Minh', district: 'Gò Vấp', ward: 'Phường 10', addressLine: 'Đường Phan Văn Trị', latitude: 10.837, longitude: 106.665, coverageRadiusM: 1500, salesChannelId: 'sc_mock_cityland', regionId: 'reg_mock_vn' },
  { id: 'cl_mock_ehome5', code: 'EHOME5', name: 'Ehome 5', province: 'Hồ Chí Minh', district: 'Quận 7', ward: 'Tân Thuận Đông', addressLine: 'Đường Huỳnh Tấn Phát', latitude: 10.756, longitude: 106.74, coverageRadiusM: 1500, salesChannelId: 'sc_mock_ehome5', regionId: 'reg_mock_vn' },
]);

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });

// Tests also serve malformed clusters, which the client must drop.
const nameOf = (cluster) => (typeof cluster?.name === 'string' ? cluster.name : '');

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
      // Without a position: ordered by name (E19-T04).
      if (!query.has('lat') && !query.has('lng')) return { body: envelope([...clusters].sort((a, b) => nameOf(a).localeCompare(nameOf(b)))) };
      // Both are required and in range, otherwise `400` (E19-T04).
      const lat = query.has('lat') && query.has('lng') ? Number(query.get('lat')) : NaN;
      const lng = query.has('lat') && query.has('lng') ? Number(query.get('lng')) : NaN;
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return failure(400, 'VALIDATION', 'lat and lng must be given together, in range');
      const covering = clusters
        .map((c) => ({ ...c, distanceM: distanceM(lat, lng, c.latitude, c.longitude) }))
        .filter((c) => c.distanceM <= c.coverageRadiusM)
        .sort((a, b) => a.distanceM - b.distanceM);
      return { body: envelope(covering) };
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
