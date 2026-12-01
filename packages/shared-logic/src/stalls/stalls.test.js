import { describe, expect, it, vi } from 'vitest';
import { ErrorKind } from '@mnd-market/api-client';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { fetchListingsPage } from '../listings/listings.js';
import { MOCK_PHOTO_ORIGIN, MOCK_STALLS, createStorefrontMockFetch, toMockStallProfile } from '../mocks/index.js';
import { fetchStall, fetchStallByStore, stallKeys, stallPath, toStallProfile, zaloContactMessage } from './stalls.js';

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
  name: ' Bếp Cô Ba ',
  locationLabel: ' Block A, Kiot 01 ',
  fulfillmentModes: ['PICKUP', 'DRONE', 'SELF_DELIVERY'],
  todayHours: { opening: '05:30', closing: '10:30' },
  operatingNow: true,
  contact: { channel: 'zalo', zaloUserId: 'zl_secret_1', url: null },
  phone: '0901234567',
  dineIn: { available: true, seats: 12, tables: 3 },
  deliveryNote: '  Giao tận cửa căn hộ.  ',
  photos: [],
};

const PHOTO = (n, extra = {}) => ({
  id: `ph_${n}`,
  caption: `Ảnh ${n}`,
  url: `https://media.example.vn/local-market/stall-photos/ph_${n}/800`,
  width: 800,
  height: 600,
  sizes: [
    { width: 1600, height: 1200, url: `https://media.example.vn/local-market/stall-photos/ph_${n}/1600` },
    { width: 800, height: 600, url: `https://media.example.vn/local-market/stall-photos/ph_${n}/800` },
  ],
  ...extra,
});

describe('toStallProfile (backend E19-T04, E19-T14, E19-T16 built)', () => {
  it('reads the built profile fields, not the earlier guess at table columns (E02-T22)', () => {
    const guessed = { ...RAW, displayName: RAW.name, buildingBlock: 'Block A', unitLabel: 'Kiot 01' };
    delete guessed.name;
    delete guessed.locationLabel;
    expect(toStallProfile(guessed)).toBeNull();
    expect(toStallProfile({ ...RAW, locationLabel: null }).locationLabel).toBe('');
    expect(toStallProfile({ ...RAW, locationLabel: 42 }).locationLabel).toBe('');
  });

  it('keeps only the public profile and the Zalo contact: no phone, no contact URL', () => {
    const profile = toStallProfile({ ...RAW, contact: { ...RAW.contact, url: 'https://zalo.me/0901234567' } });
    expect(profile).toEqual({
      id: 'stl_1',
      storeId: 'st_1',
      clusterId: 'cl_1',
      name: 'Bếp Cô Ba',
      locationLabel: 'Block A, Kiot 01',
      fulfillmentModes: ['PICKUP', 'SELF_DELIVERY'],
      todayHours: { opening: '05:30', closing: '10:30' },
      operatingNow: true,
      dineIn: { seats: 12 },
      deliveryNote: 'Giao tận cửa căn hộ.',
      photos: [],
      contact: { channel: 'zalo', zaloUserId: 'zl_secret_1' },
    });
    expect(JSON.stringify(profile)).not.toMatch(/0901234567|zalo\.me|url|phone|tables/);
  });

  it('reads a Zalo contact only with the zalo channel and an app-scoped ID (backend ADR-048 D10; ADR-003 D6)', () => {
    const contact = (value) => toStallProfile({ ...RAW, contact: value }).contact;
    expect(contact({ channel: 'zalo', zaloUserId: ' 4318807462851139021 ', url: null })).toEqual({ channel: 'zalo', zaloUserId: '4318807462851139021' });
    expect(toStallProfile({ ...RAW, contact: undefined }).contact).toBeNull();
    expect(contact(null)).toBeNull();
    expect(contact({ channel: 'oa', zaloUserId: 'oa_1' })).toBeNull();
    expect(contact({ channel: 'zalo', zaloUserId: '' })).toBeNull();
    expect(contact({ channel: 'zalo', zaloUserId: 42 })).toBeNull();
    // The built backend accepts a dot in the ID (V072), so the contact must not be dropped for one.
    expect(contact({ channel: 'zalo', zaloUserId: 'zl.user-1_a' })).toEqual({ channel: 'zalo', zaloUserId: 'zl.user-1_a' });
    expect(contact({ channel: 'zalo', zaloUserId: '+84 901 234 567' })).toBeNull();
    expect(contact({ channel: 'zalo', zaloUserId: 'x'.repeat(65) })).toBeNull();
    expect(contact({ channel: 'zalo', url: 'https://zalo.me/0901234567' })).toBeNull();
  });

  it('keeps dine-in seating only when available, with a count of 1–200 or none (backend ADR-062, E02-T17)', () => {
    const dineIn = (value) => toStallProfile({ ...RAW, dineIn: value }).dineIn;
    expect(dineIn({ available: true, seats: 1 })).toEqual({ seats: 1 });
    expect(dineIn({ available: true, seats: 200 })).toEqual({ seats: 200 });
    for (const seats of [null, undefined, 0, 201, 2.5, '12', -3]) expect(dineIn({ available: true, seats })).toEqual({ seats: null });
    for (const value of [{ available: false, seats: 12 }, { available: 'true', seats: 12 }, { seats: 12 }, null, undefined, true, 'yes']) expect(dineIn(value)).toBeNull();
  });

  it('keeps approved photos in order, at most 6, each with its renditions smallest first (backend ADR-063 D10, E02-T18)', () => {
    const photos = (value) => toStallProfile({ ...RAW, photos: value }).photos;
    expect(photos([PHOTO(1, { caption: '  Quầy  ', reviewer: 'staff_1' })])).toEqual([
      {
        id: 'ph_1',
        caption: 'Quầy',
        url: 'https://media.example.vn/local-market/stall-photos/ph_1/800',
        width: 800,
        height: 600,
        sizes: [
          { width: 800, height: 600, url: 'https://media.example.vn/local-market/stall-photos/ph_1/800' },
          { width: 1600, height: 1200, url: 'https://media.example.vn/local-market/stall-photos/ph_1/1600' },
        ],
      },
    ]);
    expect(photos([1, 2, 3, 4, 5, 6, 7].map((n) => PHOTO(n))).map((p) => p.id)).toEqual(['ph_1', 'ph_2', 'ph_3', 'ph_4', 'ph_5', 'ph_6']);
    // Without `sizes`, the 800 rendition alone; an empty caption is null.
    expect(photos([PHOTO(1, { sizes: undefined, caption: ' ' })])[0]).toMatchObject({ caption: null, sizes: [{ width: 800, height: 600, url: PHOTO(1).url }] });
    for (const value of [null, undefined, 'x', {}]) expect(photos(value)).toEqual([]);
  });

  it('drops photos outside the contract: no id, a repeated id, an unusable URL or size, or a bad caption', () => {
    const ids = (value) => toStallProfile({ ...RAW, photos: value }).photos.map((p) => p.id);
    const bad = [
      PHOTO(1, { id: ' ' }),
      PHOTO(2, { url: 'http://media.example.vn/x/800' }),
      PHOTO(3, { url: 'javascript:alert(1)' }),
      PHOTO(4, { url: '/local-market/stall-photos/ph_4/800' }),
      PHOTO(5, { width: 0 }),
      PHOTO(6, { height: 600.5 }),
      PHOTO(7, { caption: 'a'.repeat(81) }),
      PHOTO(8, { caption: 'dòng 1\ndòng 2' }),
      'ph_9',
      null,
    ];
    expect(ids([...bad, PHOTO(10), PHOTO(10, { caption: 'lặp' })])).toEqual(['ph_10']);
    // Development backends on localhost may serve http (backend ADR-064 D6); a bad extra size is skipped.
    const local = toStallProfile({ ...RAW, photos: [PHOTO(11, { url: 'http://localhost:8081/local-market/stall-photos/ph_11/800', sizes: [{ width: 1600, height: 1200, url: 'ftp://x/1600' }] })] }).photos[0];
    expect(local.sizes).toEqual([{ width: 800, height: 600, url: 'http://localhost:8081/local-market/stall-photos/ph_11/800' }]);
    expect(ids([PHOTO(12, { caption: 'ạ'.repeat(80) })])).toEqual(['ph_12']);
  });

  it('keeps the delivery note only for a self-delivering stall, and drops one outside the contract', () => {
    const note = (deliveryNote, fulfillmentModes = RAW.fulfillmentModes) => toStallProfile({ ...RAW, deliveryNote, fulfillmentModes }).deliveryNote;
    expect(note('Giao đến sảnh block.')).toBe('Giao đến sảnh block.');
    expect(note('ạ'.repeat(160))).toBe('ạ'.repeat(160));
    expect(note('Giao đến sảnh block.', ['PICKUP'])).toBeNull();
    for (const value of ['   ', '', null, undefined, 42, { text: 'x' }, 'a'.repeat(161), 'dòng 1\ndòng 2', 'tab\tnote', 'bell\u0007']) expect(note(value)).toBeNull();
  });

  it('reads todayHours as the backend sends it, "HH:mm:ss" in market time (backend ADR-067 D1), as HH:mm', () => {
    const hours = (opening, closing) => toStallProfile({ ...RAW, todayHours: { opening, closing } }).todayHours;
    expect(hours('06:00:00', '10:30:00')).toEqual({ opening: '06:00', closing: '10:30' });
    expect(hours('05:30:15.250', '23:59:59.999999')).toEqual({ opening: '05:30', closing: '23:59' });
    expect(hours('05:30', '10:30')).toEqual({ opening: '05:30', closing: '10:30' });
    for (const bad of ['6:00', '6:00:00', '24:00:00', '06:60:00', '06:00:60', '06:00:0', '06:00:00.', '06:00:00Z', ' 06:00:00', null, 600])
      expect(hours(bad, '10:30:00')).toBeNull();
    expect(toStallProfile({ ...RAW, todayHours: null }).todayHours).toBeNull();
  });

  it('handles missing or malformed fields', () => {
    expect(toStallProfile(null)).toBeNull();
    expect(toStallProfile({ ...RAW, name: ' ' })).toBeNull();
    expect(toStallProfile({ ...RAW, id: undefined })).toBeNull();
    const partial = toStallProfile({ id: 'stl_2', name: 'X', locationLabel: 'Kiot 9', todayHours: { opening: '25:00', closing: '10:00' }, operatingNow: 'yes' });
    expect(partial).toMatchObject({ storeId: null, clusterId: null, locationLabel: 'Kiot 9', fulfillmentModes: [], todayHours: null, operatingNow: false, dineIn: null, deliveryNote: null });
  });

  it('builds the English client route', () => {
    expect(stallPath('stl_mock_lunch')).toBe('/stalls/stl_mock_lunch');
    expect(stallPath('a/b c')).toBe('/stalls/a%2Fb%20c');
    expect(stallKeys.detail('stl_1')).toEqual(['stall', 'detail', 'stl_1']);
  });
});

describe('fetchStall against the stall mock', () => {
  it('returns dine-in and the delivery note in the shape of backend ADR-062 D3', async () => {
    const { apiClient } = client();
    const evening = MOCK_STALLS.find((s) => s.id === 'stl_mock_evening');
    expect(evening.deliveryNote).toBeTruthy();
    expect(toMockStallProfile(evening, '12:30')).toMatchObject({ dineIn: { available: true, seats: null }, deliveryNote: null });
    const dessert = MOCK_STALLS.find((s) => s.id === 'stl_mock_dessert');
    expect(toMockStallProfile(dessert, '12:30')).toMatchObject({ dineIn: { available: false, seats: null }, deliveryNote: null });
    expect(await fetchStall(apiClient, 'stl_mock_lunch')).toMatchObject({ dineIn: null, deliveryNote: 'Giao đến sảnh block, nhận đơn từ 2 phần.' });
    expect(await fetchStall(apiClient, 'stl_mock_evening')).toMatchObject({ dineIn: { seats: null }, deliveryNote: null });
  });

  it('returns photos in the shape of backend ADR-063 D10, from one image origin', async () => {
    const { apiClient } = client();
    const morning = await fetchStall(apiClient, 'stl_mock_morning');
    expect(morning.photos.map((p) => [p.caption, p.width, p.height, p.sizes.map((s) => s.width)])).toEqual([
      ['Quầy bánh mì buổi sáng', 800, 600, [800, 1600]],
      [null, 600, 800, [600, 1200]],
      ['Bàn ghế trước kiot', 800, 600, [800, 1600]],
    ]);
    expect(morning.photos.flatMap((p) => p.sizes.map((s) => new URL(s.url).origin))).toEqual(Array(6).fill(MOCK_PHOTO_ORIGIN));
    expect((await fetchStall(apiClient, 'stl_mock_lunch')).photos).toHaveLength(1);
    expect((await fetchStall(apiClient, 'stl_mock_evening')).photos).toEqual([]);
  });

  it('reads the profile with the storefront key, operating now by the server clock', async () => {
    const { apiClient, fetchImpl } = client();
    expect(await fetchStall(apiClient, 'stl_mock_lunch')).toMatchObject({ name: 'Cơm Nhà Lan', clusterId: 'cl_mock_ehome3', operatingNow: true, fulfillmentModes: ['SELF_DELIVERY'] });
    expect(await fetchStall(apiClient, 'stl_mock_morning')).toMatchObject({ operatingNow: false, todayHours: { opening: '05:30', closing: '10:30' }, dineIn: { seats: 12 }, deliveryNote: 'Giao tận cửa căn hộ trong 20 phút.' });
    expect(urls(fetchImpl)).toEqual(['/api/local-market/stalls/stl_mock_lunch', '/api/local-market/stalls/stl_mock_morning']);
    expect(fetchImpl.mock.calls[0][1].headers.get('X-API-Key')).toBe(PK);
  });

  it('keeps the opted-in contact the mock returns, by ID and by store, none for other stalls, and gives 404 for an unknown stall (E02-T11)', async () => {
    const { apiClient } = client();
    const evening = MOCK_STALLS.find((s) => s.id === 'stl_mock_evening');
    expect(toMockStallProfile(evening, '12:30').contact).toEqual({ channel: 'zalo', zaloUserId: evening.zaloUserId, url: null });
    expect((await fetchStall(apiClient, 'stl_mock_evening')).contact).toEqual({ channel: 'zalo', zaloUserId: evening.zaloUserId });
    expect((await fetchStallByStore(apiClient, 'st_mock_evening')).contact).toEqual({ channel: 'zalo', zaloUserId: evening.zaloUserId });
    expect((await fetchStall(apiClient, 'stl_mock_lunch')).contact).toBeNull();
    await expect(fetchStall(apiClient, 'stl_missing')).rejects.toMatchObject({ kind: ErrorKind.NOT_FOUND, status: 404 });
  });
});

describe('zaloContactMessage (ADR-003 D6; user decision 2026-12-01)', () => {
  it('holds the order number only, and nothing without one', () => {
    expect(zaloContactMessage('1041')).toBe('Đơn hàng #1041');
    expect(zaloContactMessage(' 1041 ')).toBe('Đơn hàng #1041');
    expect(zaloContactMessage(null)).toBe('');
    expect(zaloContactMessage('')).toBe('');
  });
});

describe('listings for one stall (backend ADR-051, built)', () => {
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
