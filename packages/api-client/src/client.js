// HTTP client for mnd-store-api (ADR-001 D4, Storefront SAD §9–§10). Plain JavaScript: no React, no
// platform SDKs, no endpoint functions. Every call resolves to `{ data, meta }` or rejects with
// `ApiRequestError`; an aborted call rejects with the platform's AbortError unchanged.
import { ApiRequestError, ErrorKind } from './errors.js';

const REQUEST_ID_HEADER = 'X-Request-Id';
// Only publishable keys may leave a client; the backend issues secret keys as `sk_<id>_<secret>`
// (ADR-001 D13). Header names that only ever carry server-side secrets are refused outright.
const PUBLISHABLE_KEY = /^pk_/;
const SECRET_KEY = /^sk_/;
const FORBIDDEN_HEADERS = new Set(['x-secret-key', 'x-api-secret']);

function joinUrl(baseUrl, path, query) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) {
    throw new Error(`API path must be relative to the API base and start with "/": ${String(path)}`);
  }
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null) continue;
    for (const item of Array.isArray(value) ? value : [value]) params.append(name, String(item));
  }
  const search = params.toString();
  return `${baseUrl.replace(/\/+$/, '')}${path}${search ? `?${search}` : ''}`;
}

function assertNoSecrets(headers) {
  for (const [name, value] of headers) {
    if (FORBIDDEN_HEADERS.has(name)) {
      throw new Error(`Refusing to send the secret credential header "${name}" from a client`);
    }
    if (name === 'x-api-key' && !PUBLISHABLE_KEY.test(value)) {
      throw new Error('Refusing to send an API key that is not a publishable key (pk_) from a client');
    }
    if (name === 'authorization' && SECRET_KEY.test(value.replace(/^Bearer\s+/i, ''))) {
      throw new Error('Refusing to send a secret API key (sk_) from a client');
    }
  }
}

async function readBody(response) {
  const text = await response.text();
  if (text.trim() === '') return { readable: true, body: null };
  try {
    return { readable: true, body: JSON.parse(text) };
  } catch {
    return { readable: false, body: null };
  }
}

const isEnvelope = (body) => body !== null && typeof body === 'object' && !Array.isArray(body) && 'data' in body;

/**
 * @param {object} [options]
 * @param {string} [options.baseUrl] API base, default `/api`
 * @param {typeof fetch} [options.fetchImpl] transport; tests and mocks pass their own
 * @param {() => string|null|undefined} [options.getApiKey] the storefront publishable key (ADR-003 D2)
 * @param {() => string|null|undefined} [options.getAccessToken] the in-memory session token
 * @param {(info: {accessToken: string}) => void} [options.onUnauthorized] called when a 401 answers a
 *   request that carried a session token
 * @param {(info: {accessToken: string}) => Promise<string|null>} [options.renewAccessToken] tried first on such a
 *   401: a new token makes the request run once more with it (the hook above is then not called); null falls
 *   through to the hook. Concurrent requests share the caller's single renewal.
 */
export function createApiClient({
  baseUrl = '/api',
  fetchImpl = globalThis.fetch?.bind(globalThis),
  getApiKey = () => null,
  getAccessToken = () => null,
  onUnauthorized = () => {},
  renewAccessToken = null,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('createApiClient needs a fetch implementation');

  /**
   * @param {string} method
   * @param {string} path backend path, e.g. `/local-market/clusters`
   * @param {object} [init]
   * @param {Record<string, unknown>} [init.query] query parameters; null and undefined are dropped
   * @param {unknown} [init.body] JSON body
   * @param {Record<string, string>} [init.headers] extra headers; an explicit `X-API-Key` or
   *   `Authorization` wins over the providers
   * @param {AbortSignal} [init.signal]
   */
  async function request(method, path, { query, body, headers, signal } = {}, renewed = false) {
    const url = joinUrl(baseUrl, path, query);
    const requestHeaders = new Headers({ Accept: 'application/json' });
    const apiKey = getApiKey();
    const accessToken = getAccessToken();
    if (apiKey) requestHeaders.set('X-API-Key', apiKey);
    if (accessToken) requestHeaders.set('Authorization', `Bearer ${accessToken}`);
    if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');
    for (const [name, value] of Object.entries(headers ?? {})) requestHeaders.set(name, value);
    assertNoSecrets(requestHeaders);

    // The 401 hook only expires the session whose token was actually sent.
    const sentToken = requestHeaders.get('Authorization') === `Bearer ${accessToken}` ? accessToken : null;

    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: requestHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
    } catch (cause) {
      if (cause?.name === 'AbortError' || signal?.aborted) throw cause;
      throw new ApiRequestError({ status: 0, message: 'The server could not be reached', cause });
    }

    const requestId = response.headers.get(REQUEST_ID_HEADER);
    const { readable, body: payload } = await readBody(response);

    if (response.ok) {
      if (payload === null && readable) return { data: null, meta: null };
      if (!readable || !isEnvelope(payload)) {
        throw new ApiRequestError({
          status: response.status,
          kind: ErrorKind.SERVER,
          requestId,
          message: 'The server sent a response the app could not read',
        });
      }
      return { data: payload.data ?? null, meta: payload.meta ?? null };
    }

    const error = new ApiRequestError({ status: response.status, errors: payload?.errors, requestId });
    if (response.status === 401 && sentToken) {
      if (typeof renewAccessToken === 'function' && !renewed) {
        let fresh;
        try {
          fresh = await renewAccessToken({ accessToken: sentToken });
        } catch {
          fresh = null;
        }
        // The retry sends the session token as it is now; an explicit Authorization header is kept as given.
        if (typeof fresh === 'string' && fresh !== '' && fresh !== sentToken) {
          return request(method, path, { query, body, headers, signal }, true);
        }
      }
      try {
        onUnauthorized({ accessToken: sentToken });
      } catch {
        // The hook must not replace the request's own error.
      }
    }
    throw error;
  }

  return {
    request,
    get: (path, init) => request('GET', path, init),
    delete: (path, init) => request('DELETE', path, init),
    post: (path, body, init) => request('POST', path, { ...init, body }),
    put: (path, body, init) => request('PUT', path, { ...init, body }),
    patch: (path, body, init) => request('PATCH', path, { ...init, body }),
  };
}
