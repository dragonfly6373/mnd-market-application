import { describe, expect, it, vi } from 'vitest';
import { ErrorKind } from '@mnd-market/api-client';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { fetchListingsPage } from '../listings/listings.js';
import { MOCK_STALLS, createStorefrontMockFetch, toMockStallProfile } from '../mocks/index.js';
import { fetchStall, stallKeys, stallPath, toStallProfile } from './stalls.js';

const PK = 'pk_test_storefront';
function client(now = () => new Date('2026-11-23T12:30:00+07:00')) {
  const fetchImpl = vi.fn(createStorefrontMockFetch({ now }));
  return { apiClient: createStorefrontApiClient({ publishableKey: PK, fetchImpl }), fetchImpl };
}
const urls = (fetchImpl) => fetchImpl.mock.calls.map(([url]) => String(url));

const RAW = {
  id: 'stl_1',
  storeId: 'st_1',
  clusterId: 'cl_1',
  displayName: ' Bếp Cô Ba ',
  buildingBlock: 'Block A',
  unitLabel: 'Kiot 01',
  fulfillmentModes: ['PICKUP', 'DRONE', 'SELF_DELIVERY'],
  todayHours: { opening: '05:30', closing: '10:30' },
  operatingNow: true,
  contact: { channel: 'zalo', zaloUserId: 'zl_secret_1', url: null },
  phone: '0901234567',
};

describe('toStallProfile (PROVISIONAL until E19-T04)', () => {
  it('keeps only the public profile: no contact, Zalo user ID, or phone', () => {
    const profile = toStallProfile(RAW);
    expect(profile).toEqual({
      id: 'stl_1',
      storeId: 'st_1',
      clusterId: 'cl_1',
      name: 'Bếp Cô Ba',
      locationLabel: 'Block A, Kiot 01',
      fulfillmentModes: ['PICKUP', 'SELF_DELIVERY'],
      todayHours: { opening: '05:30', closing: '10:30' },
      operatingNow: true,
    });
    expect(JSON.stringify(profile)).not.toMatch(/zl_secret_1|0901234567|contact|phone/);
  });

  it('handles missing or malformed fields', () => {
    expect(toStallProfile(null)).toBeNull();
    expect(toStallProfile({ ...RAW, displayName: ' ' })).toBeNull();
    expect(toStallProfile({ ...RAW, id: undefined })).toBeNull();
    const partial = toStallProfile({ id: 'stl_2', displayName: 'X', unitLabel: 'Kiot 9', todayHours: { opening: '25:00', closing: '10:00' }, operatingNow: 'yes' });
    expect(partial).toMatchObject({ storeId: null, clusterId: null, locationLabel: 'Kiot 9', fulfillmentModes: [], todayHours: null, operatingNow: false });
  });

  it('builds the English client route', () => {
    expect(stallPath('stl_mock_lunch')).toBe('/stalls/stl_mock_lunch');
    expect(stallPath('a/b c')).toBe('/stalls/a%2Fb%20c');
    expect(stallKeys.detail('stl_1')).toEqual(['stall', 'detail', 'stl_1']);
  });
});

describe('fetchStall against the provisional mock', () => {
  it('reads the profile with the storefront key, operating now by the server clock', async () => {
    const { apiClient, fetchImpl } = client();
    expect(await fetchStall(apiClient, 'stl_mock_lunch')).toMatchObject({ name: 'Cơm Nhà Lan', clusterId: 'cl_mock_ehome3', operatingNow: true, fulfillmentModes: ['SELF_DELIVERY'] });
    expect(await fetchStall(apiClient, 'stl_mock_morning')).toMatchObject({ operatingNow: false, todayHours: { opening: '05:30', closing: '10:30' } });
    expect(urls(fetchImpl)).toEqual(['/api/local-market/stalls/stl_mock_lunch', '/api/local-market/stalls/stl_mock_morning']);
    expect(fetchImpl.mock.calls[0][1].headers.get('X-API-Key')).toBe(PK);
  });

  it('drops the opted-in contact the mock returns, and gives 404 for an unknown stall', async () => {
    const { apiClient } = client();
    const evening = MOCK_STALLS.find((s) => s.id === 'stl_mock_evening');
    expect(toMockStallProfile(evening, '12:30').contact.zaloUserId).toBe(evening.zaloUserId);
    expect(JSON.stringify(await fetchStall(apiClient, 'stl_mock_evening'))).not.toContain(evening.zaloUserId);
    await expect(fetchStall(apiClient, 'stl_missing')).rejects.toMatchObject({ kind: ErrorKind.NOT_FOUND, status: 404 });
  });
});

describe('listings for one stall (PROVISIONAL, R8)', () => {
  it('sends stallId and returns only that stall’s products, operating or not', async () => {
    const { apiClient, fetchImpl } = client();
    const result = await fetchListingsPage(apiClient, { clusterId: 'cl_mock_ehome3', stallId: 'stl_mock_morning', filters: {}, at: '12:30' });
    expect(urls(fetchImpl)[0]).toBe('/api/local-market/clusters/cl_mock_ehome3/listings?stallId=stl_mock_morning&at=12%3A30&fulfillment=ALL&page=0&limit=20');
    expect(result.items).toHaveLength(5);
    expect(result.items.every((i) => i.stallId === 'stl_mock_morning' && i.operatingNow === false)).toBe(true);
    expect(result.hasMore).toBe(false);
  });

  it('gives an empty page for a stall of another cluster', async () => {
    const { apiClient } = client();
    const result = await fetchListingsPage(apiClient, { clusterId: 'cl_mock_ehome3', stallId: 'stl_mock_sunview', filters: {}, at: '12:30' });
    expect(result.items).toEqual([]);
  });
});
