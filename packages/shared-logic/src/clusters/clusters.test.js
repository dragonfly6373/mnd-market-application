import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorefrontApiClient, ErrorKind } from '../api/storefront-api.js';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '../mocks/index.js';
import { useClusterStore } from '../stores/cluster-store.js';
import { applySelectedClusterCheck, fetchCluster, fetchClusters, toClusterSummary, toLocationQuery } from './clusters.js';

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
