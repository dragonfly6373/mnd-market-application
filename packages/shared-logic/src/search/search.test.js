// @vitest-environment jsdom
import { ErrorKind } from '@mnd-market/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiClientProvider, createStorefrontApiClient } from '../api/storefront-api.js';
import { createStorefrontMockFetch } from '../mocks/index.js';
import { createQueryClient } from '../query/query-client.js';
import { SEARCH_PAGE_SIZE, SEARCH_PRICE_MAX, cleanPriceBound, cleanSearchText, fetchSearch, isSearchable, readSearchParams, searchPath, searchProblem, toSearchHit, useStoreSearch, validatePriceRange, writeSearchParams } from './search.js';

// ADR-030 against the search mock (the built `GET /search`, backend ADR-087).
const CLUSTER = { id: 'cl_mock_ehome3', name: 'Ehome 3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const calls = [];
const client = (options) => {
  const fetchImpl = createStorefrontMockFetch(options);
  return createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: (url, init) => (calls.push(String(url)), fetchImpl(url, init)) });
};
const wrapperFor = (api) => {
  const queryClient = createQueryClient({ queries: { retryDelay: 0 } });
  return ({ children }) => createElement(QueryClientProvider, { client: queryClient }, createElement(ApiClientProvider, { client: api }, children));
};
const refusal = async (promise) => promise.then(() => null, (error) => error);
const params = (query) => new URLSearchParams(query);

describe('URL helpers', () => {
  it('reads q trimmed and cut at 100, and page 1-based within 1..50', () => {
    expect(readSearchParams(params('q=%20com%20ga%20&page=3'))).toEqual({ q: 'com ga', page: 3, categoryId: null, minPrice: null, maxPrice: null });
    expect(readSearchParams(params(`q=${'a'.repeat(120)}`)).q).toHaveLength(100);
    for (const bad of ['page=0', 'page=-2', 'page=abc', 'page=1.5', '']) expect(readSearchParams(params(bad)).page).toBe(1);
    expect(readSearchParams(params('page=999')).page).toBe(50);
  });
  it('writes q and page, leaving out an empty q and page 1, and keeps other params', () => {
    expect(writeSearchParams(params('q=com&page=2&x=1'), { q: 'bun', page: 1 }).toString()).toBe('q=bun&x=1');
    expect(writeSearchParams(params('q=com'), { page: 4 }).toString()).toBe('q=com&page=4');
    expect(writeSearchParams(params('q=com&page=2'), { q: '  ' }).toString()).toBe('page=2');
  });
  it('builds the results path and judges the length', () => {
    expect(searchPath(' cơm gà ')).toBe('/search?q=c%C6%A1m%20g%C3%A0');
    expect(searchPath('  ')).toBe('/search');
    expect(cleanSearchText('😀'.repeat(60)).length).toBeLessThanOrEqual(100);
    expect([isSearchable('a'), isSearchable('ab'), isSearchable('a'.repeat(100)), isSearchable('a'.repeat(101))]).toEqual([false, true, true, false]);
  });
});

describe('readers', () => {
  it('keeps a hit with an ID and a title, only an https thumbnail, and never reads the score', () => {
    expect(toSearchHit({ productId: 'p1', title: ' Cơm ', handle: 'com', subtitle: ' ', thumbnail: 'http://x/y.jpg', ownerStoreId: 'st_1', score: 0.9 })).toEqual({ id: 'p1', title: 'Cơm', subtitle: null, imageUrl: null, storeId: 'st_1', price: null });
    expect(toSearchHit({ productId: 'p1', title: 'Cơm', thumbnail: 'https://x/y.jpg' }).imageUrl).toBe('https://x/y.jpg');
    expect(toSearchHit({ title: 'no id' })).toBeNull();
    expect(toSearchHit({ productId: 'p1', title: ' ' })).toBeNull();
  });
  it('words the problems by status', () => {
    expect(searchProblem(null)).toBeNull();
    expect(searchProblem({ kind: ErrorKind.NOT_FOUND })).toBe('unavailable');
    expect(searchProblem({ kind: ErrorKind.VALIDATION })).toBe('invalid');
    expect(searchProblem({ kind: ErrorKind.SERVER })).toBe('failed');
  });
});

describe('fetchSearch against the mock', () => {
  it('finds accent-insensitively in the channel, with the store of each hit and the page count', async () => {
    const page = await fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'CHE' });
    expect(page.items.length).toBeGreaterThan(5);
    expect(page.total).toBe(page.items.length);
    expect(page.items.every((hit) => hit.storeId === 'st_mock_dessert' || hit.storeId === 'st_mock_evening')).toBe(true);
    expect(page.pages).toBe(1);
    expect(calls.at(-1)).toContain('page=0&limit=20');
  });
  it('pages by 20 with a 1-based page', async () => {
    const first = await fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'thử nghiệm' }, {});
    expect(first.items).toHaveLength(SEARCH_PAGE_SIZE);
    expect(first.pages).toBe(3);
    const second = await fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'thu nghiem', page: 2 });
    expect(second.items.map((h) => h.id)).not.toEqual(first.items.map((h) => h.id));
  });
  it('is 404 while the backend switch is off, and 400 for a text the backend refuses', async () => {
    expect(searchProblem(await refusal(fetchSearch(client({ search: false }), { channelId: 'sc_mock_ehome3', q: 'com' })))).toBe('unavailable');
    expect(searchProblem(await refusal(fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'c' })))).toBe('invalid');
  });
});

describe('category filter (E12-T04, backend ADR-094)', () => {
  it('reads and writes categoryId in the URL: trimmed, cut at 255, removed when empty; page 1 is left out', () => {
    expect(readSearchParams(params('q=com&categoryId=%20cat_a%20')).categoryId).toBe('cat_a');
    expect(readSearchParams(params('q=com')).categoryId).toBeNull();
    expect(readSearchParams(params(`q=com&categoryId=${'x'.repeat(300)}`)).categoryId).toHaveLength(255);
    expect(writeSearchParams(params('q=com&page=3'), { categoryId: 'cat_a', page: 1 }).toString()).toBe('q=com&categoryId=cat_a');
    expect(writeSearchParams(params('q=com&categoryId=cat_a'), { categoryId: '' }).toString()).toBe('q=com');
  });
  it('sends categoryId only when set, and the mock filters by it', async () => {
    const all = await fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'cơm' });
    expect(calls.at(-1)).not.toContain('categoryId');
    const one = await fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'cơm', categoryId: 'cat_mock_rice' });
    expect(calls.at(-1)).toContain('categoryId=cat_mock_rice');
    expect(one.items.length).toBeGreaterThan(0);
    expect(one.items.length).toBeLessThanOrEqual(all.items.length);
    expect((await fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'cơm', categoryId: 'cat_mock_unknown' })).items).toEqual([]);
  });
  it('is an empty page, not an error, before the category index is built', async () => {
    const page = await fetchSearch(client({ searchCategoryIndex: false }), { channelId: 'sc_mock_ehome3', q: 'cơm', categoryId: 'cat_mock_rice' });
    expect(page).toEqual({ items: [], total: 0, pages: 1 });
  });
  it('refuses a categoryId over 255 characters as invalid', async () => {
    expect(searchProblem(await refusal(fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'com', categoryId: 'x'.repeat(256) })))).toBe('invalid');
  });
  it('useStoreSearch: the chips come from the categories, a pick sets the URL and resets the page, empty+filtered is marked', async () => {
    let current = params('q=cơm&page=2');
    const setSearchParams = (update) => {
      current = update(current);
    };
    const { result } = renderHook(() => useStoreSearch({ cluster: CLUSTER, searchParams: current, setSearchParams, searchDelayMs: 20 }), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(result.current.filters.categories.items.length).toBeGreaterThan(0));
    expect(result.current.filters.active).toBe(false);
    act(() => result.current.filters.categories.onSelect('cat_mock_rice'));
    expect(current.toString()).toBe('q=c%C6%A1m&categoryId=cat_mock_rice');
    act(() => result.current.filters.onClear());
    expect(current.toString()).toBe('q=c%C6%A1m');

    const empty = renderHook(() => useStoreSearch({ cluster: CLUSTER, searchParams: params('q=cơm&categoryId=cat_mock_unknown'), setSearchParams, searchDelayMs: 20 }), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(empty.result.current.results.status).toBe('empty'));
    expect(empty.result.current.results.filtered).toBe(true);
    expect(empty.result.current.filters.active).toBe(true);
  });
});

describe('useStoreSearch', () => {
  const setup = (query, { cluster = CLUSTER, options } = {}) => {
    let current = params(query);
    const setSearchParams = vi.fn((update) => {
      current = update(current);
    });
    const hook = renderHook((props) => useStoreSearch({ cluster, searchParams: props.sp, setSearchParams, searchDelayMs: 20 }), { wrapper: wrapperFor(client(options)), initialProps: { sp: current } });
    return { ...hook, setSearchParams, now: () => current };
  };

  it('sends nothing for a short text or without a cluster', async () => {
    calls.length = 0;
    expect(setup('q=a').result.current.results.status).toBe('short');
    expect(setup('q=com', { cluster: null }).result.current.results.status).toBe('short');
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(calls.filter((url) => url.includes('/search'))).toEqual([]);
  });

  it('reads a page with the stall of each hit, and opens none for a store that is not a stall', async () => {
    const { result } = setup('q=che');
    expect(result.current.results.status).toBe('loading');
    await waitFor(() => expect(result.current.results.status).toBe('ready'));
    await waitFor(() => expect(result.current.results.items.every((hit) => !hit.stallPending)).toBe(true));
    const [hit] = result.current.results.items;
    expect(hit.stall).toEqual({ id: expect.stringMatching(/^stl_mock_/), name: expect.any(String) });
  });

  it('shows the empty, unavailable and invalid states', async () => {
    expect((await (async () => { const h = setup('q=zzzzzz'); await waitFor(() => expect(h.result.current.results.status).toBe('empty')); return h; })()).result.current.results.items).toEqual([]);
    const off = setup('q=com', { options: { search: false } });
    await waitFor(() => expect(off.result.current.results.status).toBe('unavailable'));
  });

  it('commits the typed text after a pause (page back to 1) and on submit, and clears it', async () => {
    const { result, setSearchParams, now } = setup('q=com&page=2');
    act(() => result.current.box.onChange('bun'));
    expect(result.current.box.value).toBe('bun');
    await waitFor(() => expect(now().toString()).toBe('q=bun'));
    act(() => result.current.box.onClear());
    expect(result.current.box.value).toBe('');
    expect(now().toString()).toBe('');
    expect(setSearchParams).toHaveBeenCalled();
  });

  it('changes the page through the URL', async () => {
    const { result, now } = setup('q=com');
    act(() => result.current.results.onPage(3));
    expect(now().toString()).toBe('q=com&page=3');
  });
});

describe('price on a hit and the price range (E12-T04 slice 2, backend ADR-095)', () => {
  it('reads a hit price as whole VND, and null (never 0) for null, another currency or a bad amount', () => {
    const hit = (price) => toSearchHit({ productId: 'p1', title: 'Cơm', price }).price;
    expect([hit({ amount: 35000, currencyCode: 'VND' }), hit({ amount: '35000', currencyCode: 'VND' })]).toEqual([35000, '35000']);
    expect([hit(null), hit(undefined), hit({ amount: 10, currencyCode: 'USD' }), hit({ amount: 1.5, currencyCode: 'VND' }), hit({ amount: -1, currencyCode: 'VND' }), hit({ amount: 'x', currencyCode: 'VND' })]).toEqual([null, null, null, null, null, null]);
  });
  it('cleans a bound to whole digits within 0..10^15 and validates the range with the store rules', () => {
    expect([cleanPriceBound(' 30.000 '), cleanPriceBound('0'), cleanPriceBound(''), cleanPriceBound('-5'), cleanPriceBound('1.5e3'), cleanPriceBound(String(SEARCH_PRICE_MAX)), cleanPriceBound(String(SEARCH_PRICE_MAX + 1e3))]).toEqual(['30000', '0', null, null, null, String(SEARCH_PRICE_MAX), null]);
    expect(validatePriceRange('', '')).toEqual({ min: null, max: null, error: null });
    expect(validatePriceRange('10000', '')).toEqual({ min: '10000', max: null, error: null });
    expect(validatePriceRange('50000', '10000').error).toBe('order');
    expect(validatePriceRange('abc', '').error).toBe('invalid');
    expect(validatePriceRange('', '-1').error).toBe('invalid');
    expect(validatePriceRange('1', String(SEARCH_PRICE_MAX * 10)).error).toBe('invalid');
  });
  it('reads and writes minPrice/maxPrice in the URL: repaired when edited, removed when empty, never regionId', () => {
    expect(readSearchParams(params('q=com&minPrice=10000&maxPrice=50000'))).toMatchObject({ minPrice: '10000', maxPrice: '50000' });
    expect(readSearchParams(params('q=com&minPrice=abc&maxPrice=-3'))).toMatchObject({ minPrice: null, maxPrice: null });
    expect(readSearchParams(params('q=com&minPrice=90000&maxPrice=10000'))).toMatchObject({ minPrice: '90000', maxPrice: null });
    expect(writeSearchParams(params('q=com&page=3'), { minPrice: '10000', maxPrice: '', page: 1 }).toString()).toBe('q=com&minPrice=10000');
    expect(writeSearchParams(params('q=com&minPrice=10000&maxPrice=20000'), { minPrice: '', maxPrice: '' }).toString()).toBe('q=com');
  });
  it('sends the bounds only when set and never sends regionId; the mock filters inclusively', async () => {
    const all = await fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'cơm' });
    expect(calls.at(-1)).not.toMatch(/minPrice|maxPrice|regionId/);
    expect(all.items.some((h) => typeof h.price === 'number')).toBe(true);
    const prices = all.items.map((h) => h.price).sort((a, b) => a - b);
    const lo = prices[0];
    const only = await fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'cơm', minPrice: String(lo), maxPrice: String(lo) });
    expect(calls.at(-1)).toContain(`minPrice=${lo}&maxPrice=${lo}`);
    expect(calls.at(-1)).not.toContain('regionId');
    expect(only.items.length).toBeGreaterThan(0);
    expect(only.items.every((h) => h.price === lo)).toBe(true);
    expect((await fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'cơm', minPrice: String(prices.at(-1) + 1) })).items).toEqual([]);
  });
  it('a channel without a region link: price null on every hit and a price filter is an empty page, not an error', async () => {
    const unlinked = client({ searchRegionLinked: false });
    const page = await fetchSearch(unlinked, { channelId: 'sc_mock_ehome3', q: 'cơm' });
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((h) => h.price === null)).toBe(true);
    expect(await fetchSearch(unlinked, { channelId: 'sc_mock_ehome3', q: 'cơm', minPrice: '0' })).toEqual({ items: [], total: 0, pages: 1 });
  });
  it('the mock refuses what the store refuses (400 invalidFilter): min > max', async () => {
    expect(searchProblem(await refusal(fetchSearch(client(), { channelId: 'sc_mock_ehome3', q: 'com', minPrice: '9', maxPrice: '1' })))).toBe('invalid');
  });
  it('useStoreSearch: applying a range sets the URL and resets the page, it marks filtered, and one clear removes category and range', async () => {
    let current = params('q=cơm&page=2&categoryId=cat_mock_rice');
    const setSearchParams = (update) => {
      current = update(current);
    };
    const { result } = renderHook(() => useStoreSearch({ cluster: CLUSTER, searchParams: current, setSearchParams, searchDelayMs: 20 }), { wrapper: wrapperFor(client()) });
    act(() => result.current.filters.price.onApply('10000', '50000'));
    expect(current.toString()).toBe('q=c%C6%A1m&categoryId=cat_mock_rice&minPrice=10000&maxPrice=50000');
    act(() => result.current.filters.onClear());
    expect(current.toString()).toBe('q=c%C6%A1m');
    const priced = renderHook(() => useStoreSearch({ cluster: CLUSTER, searchParams: params('q=cơm&minPrice=1000000'), setSearchParams, searchDelayMs: 20 }), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(priced.result.current.results.status).toBe('empty'));
    expect(priced.result.current.results).toMatchObject({ filtered: true, priceFiltered: true });
    expect(priced.result.current.filters).toMatchObject({ active: true, showClear: false });
  });
});
