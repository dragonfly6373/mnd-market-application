import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorefrontApiClient, ErrorKind } from '../api/storefront-api.js';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '../mocks/index.js';
import { useClusterStore } from '../stores/cluster-store.js';
import {
  NEARBY_TIMEOUT_MS,
  NearbyClustersError,
  NearbyFailure,
  applySelectedClusterCheck,
  fetchCluster,
  fetchClusters,
  fetchNearbyClusters,
  locateNearbyClusters,
  toClusterSummary,
  toLocationQuery,
} from './clusters.js';

const PK = 'pk_test_storefront';
const NEAR_EHOME3 = { lat: 10.74461234, lng: 106.61398765 };

function client({ clusters, publishableKey = PK } = {}) {
  const mockFetch = createStorefrontMockFetch({ clusters });
  const fetchImpl = vi.fn(mockFetch);
  return { apiClient: createStorefrontApiClient({ publishableKey, fetchImpl }), fetchImpl };
}

const raw = (id, name, extra = {}) => ({ id, name, salesChannelId: `sc_${id}`, regionId: 'reg_vn', latitude: 10.8, longitude: 106.7, coverageRadiusM: 1000, ...extra });

beforeEach(() => {
  useClusterStore.setState(useClusterStore.getInitialState(), true);
});

describe('the built cluster shape (backend E19-T04, E02-T22)', () => {
  it('reads a detail with every built field and its adjacent clusters, keeping only the summary', async () => {
    const { apiClient } = client();
    const summary = await fetchCluster(apiClient, 'cl_mock_ehome3');
    expect(summary).toEqual({ id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn', area: 'An Lạc, Bình Tân', distanceM: null });
    for (const cluster of MOCK_CLUSTERS) {
      expect(Object.keys(cluster).sort()).toEqual(
        ['addressLine', 'code', 'coverageRadiusM', 'district', 'id', 'latitude', 'longitude', 'name', 'province', 'regionId', 'salesChannelId', 'ward'].sort(),
      );
    }
  });

  it('is refused by the mock, like the backend, when only one coordinate is given', async () => {
    const { apiClient } = client();
    await expect(apiClient.get('/local-market/clusters', { query: { lat: 10.7 } })).rejects.toMatchObject({ status: 400 });
  });
});

describe('fetchClusters', () => {
  it('without a location, lists every cluster by name in Vietnamese order', async () => {
    const clusters = [raw('c1', 'Đông Hòa'), raw('c2', 'Dĩ An'), raw('c3', 'An Phú'), raw('c4', 'Khu 10'), raw('c5', 'Khu 9')];
    const { apiClient, fetchImpl } = client({ clusters });
    const names = (await fetchClusters(apiClient)).map((c) => c.name);
    expect(names).toEqual(['An Phú', 'Dĩ An', 'Đông Hòa', 'Khu 9', 'Khu 10']);
    expect(String(fetchImpl.mock.calls[0][0])).toBe('/api/local-market/clusters');
  });

  it('with a location, sends rounded coordinates and keeps the backend order (covering clusters, nearest first)', async () => {
    const clusters = [raw('far', 'A gần', { latitude: 10.7460, longitude: 106.614, coverageRadiusM: 3000 }), ...MOCK_CLUSTERS];
    const { apiClient, fetchImpl } = client({ clusters });
    const result = await fetchClusters(apiClient, { coords: NEAR_EHOME3 });
    expect(String(fetchImpl.mock.calls[0][0])).toBe('/api/local-market/clusters?lat=10.7446&lng=106.614');
    expect(result.map((c) => c.id)).toEqual(['cl_mock_ehome3', 'far']);
    expect(result[0]).toEqual({
      id: 'cl_mock_ehome3',
      name: 'Ehome 3',
      salesChannelId: 'sc_mock_ehome3',
      regionId: 'reg_mock_vn',
      area: 'An Lạc, Bình Tân',
      distanceM: expect.any(Number),
    });
    expect(result[0].distanceM).toBeLessThan(result[1].distanceM);
  });

  it('returns an empty list when no cluster covers the location', async () => {
    const { apiClient } = client();
    await expect(fetchClusters(apiClient, { coords: { lat: 21.03, lng: 105.85 } })).resolves.toEqual([]);
  });

  it('drops clusters that cannot be selected', async () => {
    const { apiClient } = client({ clusters: [raw('ok', 'Hợp lệ'), { id: 'x', name: 'Thiếu kênh', regionId: 'r' }, null] });
    expect((await fetchClusters(apiClient)).map((c) => c.id)).toEqual(['ok']);
  });
});

describe('fetchCluster', () => {
  it('reads one cluster, and reports an unknown one as not-found', async () => {
    const { apiClient } = client();
    await expect(fetchCluster(apiClient, 'cl_mock_sunview')).resolves.toMatchObject({ id: 'cl_mock_sunview', area: 'Hiệp Bình Phước, Thủ Đức' });
    const error = await fetchCluster(apiClient, 'cl_gone').catch((e) => e);
    expect(error.kind).toBe(ErrorKind.NOT_FOUND);
  });
});

describe('the provisional mock', () => {
  it('refuses a request without the storefront key, like the backend (ADR-048 D2)', async () => {
    const mockFetch = createStorefrontMockFetch();
    const response = await mockFetch('/api/local-market/clusters', { headers: {} });
    expect(response.status).toBe(401);
  });
});

describe('toClusterSummary and toLocationQuery', () => {
  it('builds the area label from ward and district, and keeps only a numeric distance', () => {
    expect(toClusterSummary(raw('c', 'Chợ', { ward: ' Phường 1 ', district: '', distanceM: '12' }))).toMatchObject({ area: 'Phường 1', distanceM: null });
    expect(toClusterSummary({ id: 'c', name: 'Chợ', salesChannelId: 's' })).toBeNull();
  });

  it('rounds valid coordinates and refuses anything else', () => {
    expect(toLocationQuery(NEAR_EHOME3)).toEqual({ lat: 10.7446, lng: 106.614 });
    for (const coords of [null, undefined, { lat: 'x', lng: 1 }, { lat: 91, lng: 0 }, { lat: 0, lng: 181 }, { lat: NaN, lng: 0 }]) {
      expect(toLocationQuery(coords)).toBeNull();
    }
  });
});

describe('applySelectedClusterCheck', () => {
  const EHOME3 = toClusterSummary(MOCK_CLUSTERS[0]);
  const select = () => useClusterStore.getState().selectCluster(EHOME3);

  it('removes the selected cluster on a 404 and remembers its name for the picker', () => {
    select();
    expect(applySelectedClusterCheck(EHOME3.id, { error: { kind: ErrorKind.NOT_FOUND } })).toBe('removed');
    expect(useClusterStore.getState()).toMatchObject({ cluster: null, removedCluster: { name: 'Ehome 3' } });
    useClusterStore.getState().selectCluster(EHOME3);
    expect(useClusterStore.getState().removedCluster).toBeNull();
  });

  it('stores a changed name, channel, or region', () => {
    select();
    expect(applySelectedClusterCheck(EHOME3.id, { data: { ...EHOME3, salesChannelId: 'sc_new' } })).toBe('updated');
    expect(useClusterStore.getState().cluster).toEqual({ id: EHOME3.id, name: 'Ehome 3', salesChannelId: 'sc_new', regionId: 'reg_mock_vn' });
  });

  it('keeps the selection on any other failure, on unchanged data, and for a stale id', () => {
    select();
    expect(applySelectedClusterCheck(EHOME3.id, { error: { kind: ErrorKind.NETWORK } })).toBe('unchanged');
    expect(applySelectedClusterCheck(EHOME3.id, { data: EHOME3 })).toBe('unchanged');
    expect(applySelectedClusterCheck('cl_other', { error: { kind: ErrorKind.NOT_FOUND } })).toBe('unchanged');
    expect(useClusterStore.getState().cluster?.id).toBe(EHOME3.id);
  });
});

describe('nearby clusters from a Zalo location token (backend ADR-054, provisional mock; E02-T15)', () => {
  const ACCESS = 'zat_mock_buyer';
  const zalo = ({ location = 'zloc_mock_ehome3', access = ACCESS } = {}) => ({
    getLocationToken: vi.fn(typeof location === 'function' ? location : async () => location),
    getAccessToken: vi.fn(typeof access === 'function' ? access : async () => access),
  });
  const calls = (fetchImpl) => fetchImpl.mock.calls.map(([url, init]) => ({ url: String(url), method: init.method, headers: new Headers(init.headers), body: init.body }));

  it('posts exactly both tokens in the body with the storefront key, and nothing in the URL or another header', async () => {
    const { apiClient, fetchImpl } = client();
    const clusters = await fetchNearbyClusters(apiClient, { zaloAccessToken: ACCESS, zaloLocationToken: 'zloc_mock_ehome3' });
    expect(clusters).toEqual([{ id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn', area: 'An Lạc, Bình Tân', distanceM: null }]);
    const [call] = calls(fetchImpl);
    expect(call).toMatchObject({ url: '/api/local-market/clusters/nearby', method: 'POST' });
    expect(JSON.parse(call.body)).toEqual({ zaloAccessToken: ACCESS, zaloLocationToken: 'zloc_mock_ehome3' });
    expect([...call.headers.keys()].sort()).toEqual(['accept', 'content-type', 'x-api-key']);
    expect(call.headers.get('X-API-Key')).toBe(PK);
  });

  it('keeps the backend order (nearest first) and drops clusters that cannot be selected', async () => {
    const clusters = [
      raw('wide', 'A rộng', { latitude: 10.75, longitude: 106.62, coverageRadiusM: 5000 }),
      raw('near', 'Z gần', { latitude: 10.7446, longitude: 106.6139, coverageRadiusM: 500 }),
      { id: 'broken', name: 'Thiếu kênh', latitude: 10.7446, longitude: 106.6139, coverageRadiusM: 500 },
    ];
    const { apiClient } = client({ clusters });
    expect((await fetchNearbyClusters(apiClient, { zaloAccessToken: ACCESS, zaloLocationToken: 'zloc_mock_ehome3' })).map((c) => c.id)).toEqual(['near', 'wide']);
  });

  it('the mock answers like ADR-054 D1, D5: no distance, an empty list, 400, 422, 503, and 401 without a key', async () => {
    const { apiClient } = client();
    const { data } = await apiClient.post('/local-market/clusters/nearby', { zaloAccessToken: ACCESS, zaloLocationToken: 'zloc_mock_ehome3' });
    expect(data.map((c) => c.id)).toEqual(['cl_mock_ehome3']);
    // The built route drops only `distanceM`; the cluster's own coordinates stay (E19-T12).
    expect(data[0]).not.toHaveProperty('distanceM');
    expect(data[0]).toMatchObject({ latitude: expect.any(Number), longitude: expect.any(Number) });
    await expect(fetchNearbyClusters(apiClient, { zaloAccessToken: ACCESS, zaloLocationToken: 'zloc_mock_far' })).resolves.toEqual([]);
    await expect(fetchNearbyClusters(apiClient, { zaloAccessToken: ' ', zaloLocationToken: 'x'.repeat(4097) })).rejects.toMatchObject({
      status: 400,
      errors: [{ field: 'zaloAccessToken' }, { field: 'zaloLocationToken' }],
    });
    await expect(fetchNearbyClusters(apiClient, { zaloAccessToken: ACCESS, zaloLocationToken: 'zloc_mock_expired' })).rejects.toMatchObject({ status: 422, errors: [{ code: 'VALIDATION_ERROR', reason: 'LOCATION_TOKEN_INVALID' }] });
    await expect(fetchNearbyClusters(apiClient, { zaloAccessToken: ACCESS, zaloLocationToken: 'zloc_unknown' })).rejects.toMatchObject({ status: 422 });
    await expect(fetchNearbyClusters(apiClient, { zaloAccessToken: ACCESS, zaloLocationToken: 'zloc_mock_down' })).rejects.toMatchObject({ status: 503, errors: [{ code: 'SERVICE_UNAVAILABLE', reason: 'LOCATION_UNAVAILABLE' }] });
    const keyless = await createStorefrontMockFetch()('/api/local-market/clusters/nearby', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ zaloAccessToken: ACCESS, zaloLocationToken: 'zloc_mock_ehome3' }),
    });
    expect(keyless.status).toBe(401);
  });

  it('locateNearbyClusters asks Zalo for the location token first, then the access token, and sends both', async () => {
    const { apiClient, fetchImpl } = client();
    const binding = zalo();
    await expect(locateNearbyClusters(apiClient, binding)).resolves.toMatchObject([{ id: 'cl_mock_ehome3' }]);
    expect(binding.getLocationToken.mock.invocationCallOrder[0]).toBeLessThan(binding.getAccessToken.mock.invocationCallOrder[0]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('a declined prompt is DENIED; any other Zalo failure, an empty token, or no access token is UNAVAILABLE, with no request', async () => {
    const cases = [
      [{ location: async () => Promise.reject({ denied: true }) }, NearbyFailure.DENIED],
      [{ location: async () => Promise.reject(new Error('Request limit exceeded')) }, NearbyFailure.UNAVAILABLE],
      [{ location: '' }, NearbyFailure.UNAVAILABLE],
      [{ location: null }, NearbyFailure.UNAVAILABLE],
      [{ access: '' }, NearbyFailure.UNAVAILABLE],
      [{ access: async () => Promise.reject(new Error('no token')) }, NearbyFailure.UNAVAILABLE],
    ];
    for (const [options, reason] of cases) {
      const { apiClient, fetchImpl } = client();
      const error = await locateNearbyClusters(apiClient, zalo(options)).catch((e) => e);
      expect(error).toBeInstanceOf(NearbyClustersError);
      expect(error.reason).toBe(reason);
      expect(fetchImpl).not.toHaveBeenCalled();
    }
  });

  it('a refused token, an unavailable service, offline, and the time budget all end as UNAVAILABLE, with no token in the error', async () => {
    for (const location of ['zloc_mock_expired', 'zloc_mock_down']) {
      const { apiClient } = client();
      const error = await locateNearbyClusters(apiClient, zalo({ location })).catch((e) => e);
      expect(error).toMatchObject({ reason: NearbyFailure.UNAVAILABLE });
      expect(JSON.stringify({ message: error.message, cause: error.cause })).not.toMatch(/zloc_|zat_/);
    }
    const offline = createStorefrontApiClient({ publishableKey: PK, fetchImpl: async () => Promise.reject(new TypeError('Failed to fetch')) });
    await expect(locateNearbyClusters(offline, zalo())).rejects.toMatchObject({ reason: NearbyFailure.UNAVAILABLE });

    // A backend that never answers: the request is aborted after the budget.
    const hanging = createStorefrontApiClient({
      publishableKey: PK,
      fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
    });
    expect(NEARBY_TIMEOUT_MS).toBe(6000);
    await expect(locateNearbyClusters(hanging, zalo(), { timeoutMs: 20 })).rejects.toMatchObject({ reason: NearbyFailure.UNAVAILABLE });
  });
});
