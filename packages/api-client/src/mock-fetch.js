// Provisional mock transport (ADR-001 D4, Storefront SAD §9). Feature code puts its canned answers
// for not-yet-accepted backend contracts in `*.mock.js` files and serves them through this fetch.
// Apps import this module only behind their explicit development flag, so it stays out of
// production bundles.

const json = (status, body, requestId) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Request-Id': requestId },
  });

function compile(routeKey) {
  const [method, pattern] = routeKey.trim().split(/\s+/);
  if (!method || !pattern?.startsWith('/')) throw new Error(`Mock route must look like "GET /path": ${routeKey}`);
  const names = [];
  const source = pattern
    .split('/')
    .map((segment) => {
      if (!segment.startsWith(':')) return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      names.push(segment.slice(1));
      return '([^/]+)';
    })
    .join('/');
  return { method: method.toUpperCase(), regex: new RegExp(`^${source}$`), names };
}

/**
 * @param {object} options
 * @param {string} [options.baseUrl] the same base the client uses, default `/api`
 * @param {Record<string, (req: {params: object, query: URLSearchParams, body: unknown, headers: Headers})
 *   => {status?: number, body?: unknown} | Promise<{status?: number, body?: unknown}>>} options.routes
 *   keyed `"METHOD /path/:param"`; a handler returns the status and the full envelope
 */
export function createMockFetch({ baseUrl = '/api', routes }) {
  const compiled = Object.entries(routes).map(([key, handler]) => ({ ...compile(key), handler }));
  const base = baseUrl.replace(/\/+$/, '');
  let sequence = 0;

  async function mockFetch(input, init = {}) {
    if (init.signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
    const url = new URL(String(input), 'http://mock.invalid');
    const path = url.pathname.startsWith(base) ? url.pathname.slice(base.length) || '/' : url.pathname;
    const method = (init.method ?? 'GET').toUpperCase();
    const requestId = `mock-${++sequence}`;

    for (const route of compiled) {
      const match = route.method === method && route.regex.exec(path);
      if (!match) continue;
      const params = Object.fromEntries(route.names.map((name, i) => [name, decodeURIComponent(match[i + 1])]));
      const body = typeof init.body === 'string' && init.body !== '' ? JSON.parse(init.body) : undefined;
      const { status = 200, body: payload = null } =
        (await route.handler({ params, query: url.searchParams, body, headers: new Headers(init.headers) })) ?? {};
      return json(status, payload, requestId);
    }
    return json(404, { data: null, meta: null, errors: [{ code: 'MOCK_NOT_FOUND', message: `No mock for ${method} ${path}` }] }, requestId);
  }

  mockFetch.isMock = true;
  return mockFetch;
}

/**
 * Chooses the transport. The mock is used only when `useMocks` is exactly `true`, so a missing,
 * misspelled, or string-valued flag always means the real backend.
 */
export function selectFetch({ useMocks, mockFetch, fetchImpl = globalThis.fetch?.bind(globalThis) } = {}) {
  if (useMocks === true) {
    if (typeof mockFetch !== 'function') throw new Error('useMocks is on but no mock fetch was given');
    return mockFetch;
  }
  return fetchImpl;
}
