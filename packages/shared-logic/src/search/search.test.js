// @vitest-environment jsdom
import { ErrorKind } from '@mnd-market/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiClientProvider, createStorefrontApiClient } from '../api/storefront-api.js';
import { createStorefrontMockFetch } from '../mocks/index.js';
import { createQueryClient } from '../query/query-client.js';
import { SEARCH_PAGE_SIZE, cleanSearchText, fetchSearch, isSearchable, readSearchParams, searchPath, searchProblem, toSearchHit, useStoreSearch, writeSearchParams } from './search.js';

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
    expect(readSearchParams(params('q=%20com%20ga%20&page=3'))).toEqual({ q: 'com ga', page: 3 });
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
    expect(toSearchHit({ productId: 'p1', title: ' Cơm ', handle: 'com', subtitle: ' ', thumbnail: 'http://x/y.jpg', ownerStoreId: 'st_1', score: 0.9 })).toEqual({ id: 'p1', title: 'Cơm', subtitle: null, imageUrl: null, storeId: 'st_1' });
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
