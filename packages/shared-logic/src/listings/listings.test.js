import { describe, expect, it, vi } from 'vitest';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { MOCK_CATEGORIES, createStorefrontMockFetch, fold } from '../mocks/index.js';
import { TimeSlotCode, getTimeSlot } from '../utils/time-slot.js';
import { Fulfillment, SEARCH_MAX_LENGTH, fetchCategories, fetchListingsPage, hasNextPage, toCategory, toListingCard, toListingFilters } from './listings.js';
import { SLOT_CATEGORY_HANDLES, defaultCategoryFor } from './slot-categories.js';
import { readDiscoveryParams, writeDiscoveryParams } from './use-home-discovery.js';

const PK = 'pk_test_storefront';
// The mock server's clock is the list's `at` unless a test says otherwise, as in a real request.
function client(now = '2026-11-23T07:30:00+07:00') {
  const fetchImpl = vi.fn(createStorefrontMockFetch({ now: () => new Date(now) }));
  return { apiClient: createStorefrontApiClient({ publishableKey: PK, fetchImpl }), fetchImpl };
}
const urls = (fetchImpl) => fetchImpl.mock.calls.map(([url]) => String(url));
const page = (apiClient, filters = {}, extra = {}) => fetchListingsPage(apiClient, { clusterId: 'cl_mock_ehome3', filters, at: '07:30', ...extra });

describe('fetchListingsPage', () => {
  it('sends at, the fulfillment filter, and the page in the documented parameters, and omits empty filters', async () => {
    const { apiClient, fetchImpl } = client('2026-11-23T17:00:00+07:00');
    const result = await page(apiClient, {}, { at: '17:00' });
    expect(urls(fetchImpl)).toEqual(['/api/local-market/clusters/cl_mock_ehome3/listings?at=17%3A00&fulfillment=ALL&page=0&limit=20']);
    expect(result).toMatchObject({ page: 0, at: '17:00', hasMore: true });
    expect(result.items).toHaveLength(20);
    // Newest first among the stalls open now (backend ADR-051 D4 flags).
    expect(result.items[0]).toMatchObject({ title: 'Sữa chua trái cây', stallId: 'stl_mock_dessert', operatingNow: true, operatingAt: true });
  });

  it('lists only the stalls operating at `at` across the cluster (backend ADR-051 D3)', async () => {
    const { apiClient } = client();
    const result = await page(apiClient);
    expect(result).toMatchObject({ hasMore: false });
    expect(result.items).toHaveLength(5);
    expect(result.items.every((i) => i.stallId === 'stl_mock_morning' && i.operatingAt)).toBe(true);
  });

  it('pages until the total is reached', async () => {
    const { apiClient } = client('2026-11-23T17:00:00+07:00');
    const second = await page(apiClient, {}, { page: 1, at: '17:00' });
    expect(second).toMatchObject({ page: 1, hasMore: false });
    expect(second.items).toHaveLength(2);
  });

  it('searches without accents (đ → d), by dish or stall name, and filters by category and fulfillment', async () => {
    const { apiClient, fetchImpl } = client();
    expect((await page(apiClient, { q: ' bun rieu ' })).items.map((i) => i.title)).toEqual(['Bún riêu cua']);
    expect(urls(fetchImpl)[0]).toContain('q=bun+rieu&');
    expect((await page(apiClient, { q: 'co ba' })).items.every((i) => i.stallName === 'Bếp Cô Ba')).toBe(true);
    const rice = await page(apiClient, { categoryId: 'cat_mock_rice' }, { at: '12:30' });
    expect(rice.items.map((i) => i.title).sort()).toEqual(['Canh chua cá lóc', 'Cơm chiên dương châu', 'Cơm gà xối mỡ', 'Cơm tấm sườn bì chả']);
    // At 10:15 the morning stall (pickup and delivery) and the lunch stall (delivery only) are both open.
    const pickup = await page(apiClient, { fulfillment: Fulfillment.PICKUP }, { at: '10:15' });
    expect(pickup.items).toHaveLength(5);
    expect(pickup.items.every((i) => i.fulfillmentModes.includes('PICKUP'))).toBe(true);
    expect(pickup.items.some((i) => i.stallName === 'Cơm Nhà Lan')).toBe(false);
  });
});

describe('fetchCategories', () => {
  it('asks the catalog for the channel’s categories', async () => {
    const { apiClient, fetchImpl } = client();
    const categories = await fetchCategories(apiClient, 'sc_mock_ehome3');
    expect(urls(fetchImpl)).toEqual(['/api/categories?channelId=sc_mock_ehome3&page=0&limit=100']);
    expect(categories.map((c) => c.handle)).toEqual(['an-sang', 'ca-phe', 'com', 'bun-pho', 'an-vat', 'an-dem']);
    expect(await fetchCategories(apiClient, 'sc_mock_ehome5')).toEqual([]);
  });
});

describe('adapters', () => {
  const raw = { productId: 'p1', title: ' Phở ', thumbnail: 'https://img.example.vn/p1.jpg', price: { amount: '45000', currencyCode: 'VND' }, stall: { id: 's1', name: 'Tâm', operatingNow: true }, fulfillmentModes: ['PICKUP', 'DRONE'] };

  it('reads a listing, keeping only a whole VND price, an https image, and known fulfillment modes', () => {
    expect(toListingCard(raw)).toEqual({ id: 'p1', title: 'Phở', imageUrl: 'https://img.example.vn/p1.jpg', price: '45000', stallId: 's1', stallName: 'Tâm', operatingNow: true, operatingAt: false, fulfillmentModes: ['PICKUP'], variants: [] });
    expect(toListingCard({ ...raw, stall: { ...raw.stall, operatingAt: true } }).operatingAt).toBe(true);
    expect(toListingCard({ ...raw, price: { amount: 4.5, currencyCode: 'VND' } }).price).toBeNull();
    // R11: orderable variants only, each with a whole VND price.
    const variants = [
      { id: 'v1', title: ' Nhỏ ', price: { amount: 40000, currencyCode: 'VND' } },
      { id: 'v2', title: 'Lớn', price: { amount: 45000.5, currencyCode: 'VND' } },
      { id: '', title: 'X', price: { amount: 1, currencyCode: 'VND' } },
      { id: 'v4', title: null, price: { amount: 1, currencyCode: 'USD' } },
      { id: 'v5', title: null, price: { amount: 50000, currencyCode: 'VND' } },
    ];
    expect(toListingCard({ ...raw, variants }).variants).toEqual([{ id: 'v1', title: 'Nhỏ', price: 40000 }, { id: 'v5', title: '', price: 50000 }]);
    expect(toListingCard({ ...raw, price: { amount: 45000, currencyCode: 'USD' } }).price).toBeNull();
    expect(toListingCard({ ...raw, thumbnail: 'http://img.example.vn/p1.jpg' }).imageUrl).toBeNull();
    expect(toListingCard({ ...raw, stall: null })).toBeNull();
    expect(toCategory({ id: 'c', name: 'Cơm', handle: 'com' })).toEqual({ id: 'c', name: 'Cơm', handle: 'com' });
    expect(toCategory({ id: 'c' })).toBeNull();
  });

  it('normalizes filters and computes the next page', () => {
    expect(toListingFilters({ q: '  ', categoryId: '', fulfillment: 'DRONE' })).toEqual({ q: '', categoryId: null, fulfillment: 'ALL' });
    expect(hasNextPage({ total: 40, page: 1, limit: 20 }, 1, 20)).toBe(false);
    expect(hasNextPage({ total: 41, page: 1, limit: 20 }, 1, 20)).toBe(true);
    expect(hasNextPage(null, 0, 20)).toBe(true);
    expect(hasNextPage(null, 0, 7)).toBe(false);
  });

  it('cuts the search text to the backend limit of 100 characters without splitting one (E19-T04, E02-T22)', () => {
    expect(SEARCH_MAX_LENGTH).toBe(100);
    const q = (value) => toListingFilters({ q: value }).q;
    expect(q('ạ'.repeat(100))).toBe('ạ'.repeat(100));
    expect(q('ạ'.repeat(130))).toBe('ạ'.repeat(100));
    expect(q(`${'a'.repeat(99)}😀b`)).toBe('a'.repeat(99));
    expect(q(`${'a'.repeat(99)} ${'b'.repeat(10)}`)).toBe('a'.repeat(99));
  });

  it('never sends a search the backend refuses', async () => {
    const { apiClient, fetchImpl } = client();
    const result = await page(apiClient, { q: 'bánh '.repeat(40) });
    expect(new URL(urls(fetchImpl)[0], 'http://x').searchParams.get('q').length).toBeLessThanOrEqual(100);
    expect(result.items).toEqual(expect.any(Array));
  });

  it('folds Vietnamese for search like the backend phase 1 rule', () => {
    expect(fold('Bún Riêu Đồng Tháp')).toBe('bun rieu dong thap');
  });
});

describe('default category chip per time slot (ADR-001 D11, user decision 2026-11-23)', () => {
  // 2026-11-23 in Asia/Ho_Chi_Minh (UTC+7): HH:mm local is (HH-7):mm UTC.
  const at = (hhmm) => new Date(`2026-11-23T${hhmm}:00+07:00`);

  it.each([
    ['04:59', TimeSlotCode.NIGHT, 'cat_mock_late_night'],
    ['05:00', TimeSlotCode.MORNING, 'cat_mock_breakfast'],
    ['09:59', TimeSlotCode.MORNING, 'cat_mock_breakfast'],
    ['10:00', TimeSlotCode.LUNCH, 'cat_mock_rice'],
    ['13:59', TimeSlotCode.LUNCH, 'cat_mock_rice'],
    ['14:00', TimeSlotCode.AFTERNOON_EVENING, 'cat_mock_snacks'],
    ['19:59', TimeSlotCode.AFTERNOON_EVENING, 'cat_mock_snacks'],
    ['20:00', TimeSlotCode.NIGHT, 'cat_mock_late_night'],
    ['00:00', TimeSlotCode.NIGHT, 'cat_mock_late_night'],
  ])('%s → %s → %s', (hhmm, slot, categoryId) => {
    const { code } = getTimeSlot(at(hhmm));
    expect(code).toBe(slot);
    expect(defaultCategoryFor(code, MOCK_CATEGORIES)).toBe(categoryId);
  });

  it('takes the first listed handle the channel has, and falls back to all', () => {
    const coffeeOnly = MOCK_CATEGORIES.filter((c) => c.handle === 'ca-phe');
    expect(defaultCategoryFor(TimeSlotCode.MORNING, coffeeOnly)).toBe('cat_mock_coffee');
    expect(defaultCategoryFor(TimeSlotCode.LUNCH, coffeeOnly)).toBeNull();
    expect(defaultCategoryFor(TimeSlotCode.MORNING, [])).toBeNull();
    expect(defaultCategoryFor('UNKNOWN', MOCK_CATEGORIES)).toBeNull();
    for (const handles of Object.values(SLOT_CATEGORY_HANDLES)) expect(handles.length).toBeGreaterThan(0);
  });
});

describe('discovery URL params (English names, SAD §4)', () => {
  it('reads q, category, and fulfillment, with absent category meaning the slot default', () => {
    expect(readDiscoveryParams(new URLSearchParams(''))).toEqual({ q: '', category: null, fulfillment: 'ALL' });
    expect(readDiscoveryParams(new URLSearchParams('q=+pho+&category=all&fulfillment=pickup'))).toEqual({ q: 'pho', category: 'all', fulfillment: 'PICKUP' });
    expect(readDiscoveryParams(new URLSearchParams('category=cat_1&fulfillment=delivery'))).toMatchObject({ category: 'cat_1', fulfillment: 'SELF_DELIVERY' });
    expect(readDiscoveryParams(new URLSearchParams('fulfillment=SELF_DELIVERY')).fulfillment).toBe('ALL');
  });

  it('writes changes, removing empty values and keeping unrelated params', () => {
    const start = new URLSearchParams('q=pho&utm=x&fulfillment=pickup');
    expect(writeDiscoveryParams(start, { q: '  com tam ', category: 'all' }).toString()).toBe('q=com+tam&utm=x&fulfillment=pickup&category=all');
    expect(writeDiscoveryParams(start, { q: '', fulfillment: 'ALL' }).toString()).toBe('utm=x');
    expect(writeDiscoveryParams(start, { fulfillment: 'SELF_DELIVERY' }).get('fulfillment')).toBe('delivery');
    expect(start.toString()).toBe('q=pho&utm=x&fulfillment=pickup');
  });
});
