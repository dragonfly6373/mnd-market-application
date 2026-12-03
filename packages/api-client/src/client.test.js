import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from './client.js';
import { ApiRequestError, ErrorKind } from './errors.js';

const PK = 'pk_3f2c9a1e-0000-4000-8000-000000000000_cHVibGlzaGFibGU';

function respond(status, body, headers = {}) {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  return new Response(status === 204 ? null : text, {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-1', ...headers },
  });
}

function setup({ response = respond(200, { data: null, meta: null, errors: [] }), ...options } = {}) {
  const fetchImpl = vi.fn(async (_url, init) => {
    if (init.signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
    return typeof response === 'function' ? response(_url, init) : response.clone();
  });
  const client = createApiClient({ baseUrl: '/api', fetchImpl, ...options });
  const lastCall = () => {
    const [url, init] = fetchImpl.mock.calls.at(-1);
    return { url, init, headers: init.headers };
  };
  return { client, fetchImpl, lastCall };
}

async function failure(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected the request to fail');
}

describe('success', () => {
  it('unwraps the envelope to { data, meta } and builds the URL from base, path, and query', async () => {
    const { client, lastCall } = setup({ response: respond(200, { data: [{ id: 'cl_1' }], meta: null, errors: [] }) });
    await expect(
      client.get('/local-market/clusters', { query: { lat: 10.77, lng: 106.7, q: undefined, tag: ['a', 'b'] } }),
    ).resolves.toEqual({ data: [{ id: 'cl_1' }], meta: null });
    const { url, init } = lastCall();
    expect(url).toBe('/api/local-market/clusters?lat=10.77&lng=106.7&tag=a&tag=b');
    expect(init.method).toBe('GET');
    expect(init.body).toBeUndefined();
  });

  it('returns pagination meta as sent', async () => {
    const meta = { total: 42, page: 2, limit: 20 };
    const { client } = setup({ response: respond(200, { data: [], meta, errors: [] }) });
    await expect(client.get('/local-market/clusters/cl_1/listings')).resolves.toEqual({ data: [], meta });
  });

  it('sends a JSON body with a content type', async () => {
    const { client, lastCall } = setup();
    await client.post('/carts/guest', { storeId: 'st_1' });
    const { init, headers } = lastCall();
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"storeId":"st_1"}');
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('treats an empty 204 as { data: null, meta: null }', async () => {
    const { client } = setup({ response: respond(204) });
    await expect(client.delete('/carts/c_1/line-items/l_1')).resolves.toEqual({ data: null, meta: null });
  });

  it('rejects a successful response that is not a readable envelope as a server error', async () => {
    for (const body of ['<html>oops</html>', { id: 'not-an-envelope' }]) {
      const { client } = setup({ response: respond(200, body) });
      const error = await failure(client.get('/x'));
      expect(error).toBeInstanceOf(ApiRequestError);
      expect(error.kind).toBe(ErrorKind.SERVER);
      expect(error.status).toBe(200);
      expect(error.requestId).toBe('req-1');
    }
  });

  it('refuses a path that is absolute or protocol-relative, before any request', async () => {
    const { client, fetchImpl } = setup();
    for (const path of ['https://evil.example/x', '//evil.example/x', 'local-market']) {
      await expect(client.get(path)).rejects.toThrow(/start with "\/"/);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('errors', () => {
  it.each([
    [400, ErrorKind.VALIDATION],
    [401, ErrorKind.UNAUTHORIZED],
    [403, ErrorKind.FORBIDDEN],
    [404, ErrorKind.NOT_FOUND],
    [409, ErrorKind.CONFLICT],
    [410, ErrorKind.CONFLICT],
    [422, ErrorKind.UNPROCESSABLE],
    [429, ErrorKind.RATE_LIMITED],
    [500, ErrorKind.SERVER],
    [503, ErrorKind.SERVER],
    [418, ErrorKind.SERVER],
  ])('maps status %i to kind %s with the envelope errors and request ID', async (status, kind) => {
    const errors = [{ code: 'SOME_CODE', message: 'Something went wrong' }];
    const { client } = setup({ response: respond(status, { data: null, meta: null, errors }) });
    const error = await failure(client.get('/x'));
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ status, kind, requestId: 'req-1', message: 'Something went wrong' });
    expect(error.errors).toEqual([{ code: 'SOME_CODE', message: 'Something went wrong', field: null }]);
    expect(error.hasCode('SOME_CODE')).toBe(true);
  });

  // Backend E20-T10 (user decision 26a): after the IAM cutover a 401 carries `UNAUTHORIZED` and a 403 `FORBIDDEN`; before it, `VALIDATION_ERROR`.
  // The kind comes from the HTTP status, so both shapes behave the same.
  it.each([
    [401, 'VALIDATION_ERROR', ErrorKind.UNAUTHORIZED],
    [401, 'UNAUTHORIZED', ErrorKind.UNAUTHORIZED],
    [403, 'VALIDATION_ERROR', ErrorKind.FORBIDDEN],
    [403, 'FORBIDDEN', ErrorKind.FORBIDDEN],
  ])('status %i with envelope code %s is kind %s, and keeps a reason', async (status, code, kind) => {
    const { client } = setup({ response: respond(status, { data: null, meta: null, errors: [{ code, message: 'Refused', reason: 'signInRequired' }] }) });
    const error = await failure(client.get('/x'));
    expect(error).toMatchObject({ status, kind });
    expect(error.hasCode(code)).toBe(true);
    expect(error.hasReason('signInRequired')).toBe(true);
  });

  it('expires the session on a 401 whichever envelope code it carries', async () => {
    for (const code of ['VALIDATION_ERROR', 'UNAUTHORIZED']) {
      const onUnauthorized = vi.fn();
      const { client } = setup({ response: respond(401, { data: null, meta: null, errors: [{ code, message: 'x' }] }), getAccessToken: () => 'jwt-abc', onUnauthorized });
      await failure(client.get('/x'));
      expect(onUnauthorized).toHaveBeenCalledWith({ accessToken: 'jwt-abc' });
    }
  });

  it('names a refusal by its code or by an additive reason (our R21), and drops a blank reason', async () => {
    const errors = [{ code: 'DOMAIN_CONFLICT', message: 'The stall is not taking orders now', reason: 'stallNotOperating' }, { code: 'signInRequired', message: 'x', reason: '' }];
    const { client } = setup({ response: respond(409, { data: null, meta: null, errors }) });
    const error = await failure(client.get('/x'));
    expect(error.errors).toEqual([
      { code: 'DOMAIN_CONFLICT', message: 'The stall is not taking orders now', field: null, reason: 'stallNotOperating' },
      { code: 'signInRequired', message: 'x', field: null },
    ]);
    expect(error.hasReason('stallNotOperating')).toBe(true);
    expect(error.hasReason('signInRequired')).toBe(true);
    expect(error.hasReason('cartCompleted')).toBe(false);
    expect(error.hasCode('stallNotOperating')).toBe(false);
  });

  it('splits validation errors into field and form errors', async () => {
    const errors = [
      { code: 'VALIDATION_ERROR', message: 'quantity: must be positive', field: 'lines[0].quantity' },
      { code: 'VALIDATION_ERROR', message: 'second message for the same field', field: 'lines[0].quantity' },
      { code: 'VALIDATION_ERROR', message: 'Cart is closed' },
    ];
    const { client } = setup({ response: respond(400, { data: null, meta: null, errors }) });
    const error = await failure(client.post('/carts/c_1/line-items', {}));
    expect(error.fieldErrors).toEqual({ 'lines[0].quantity': 'quantity: must be positive' });
    expect(error.formErrors).toEqual(['Cart is closed']);
  });

  it('keeps a failure with an unreadable body as its status kind, with a generic message', async () => {
    const { client } = setup({ response: respond(502, '<html>Bad gateway</html>') });
    const error = await failure(client.get('/x'));
    expect(error).toMatchObject({ status: 502, kind: ErrorKind.SERVER, errors: [] });
    expect(error.message).toBe('Request failed with status 502');
  });

  it('turns a transport failure into a network error with status 0', async () => {
    const { client } = setup({
      response: () => {
        throw new TypeError('fetch failed');
      },
    });
    const error = await failure(client.get('/x'));
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ status: 0, kind: ErrorKind.NETWORK, requestId: null });
    expect(error.cause).toBeInstanceOf(TypeError);
  });

  it('passes an abort through as the AbortError, not an ApiRequestError', async () => {
    const { client } = setup();
    const controller = new AbortController();
    controller.abort();
    const error = await failure(client.get('/x', { signal: controller.signal }));
    expect(error).not.toBeInstanceOf(ApiRequestError);
    expect(error.name).toBe('AbortError');
  });

  it('forwards the signal to fetch', async () => {
    const { client, lastCall } = setup();
    const controller = new AbortController();
    await client.get('/x', { signal: controller.signal });
    expect(lastCall().init.signal).toBe(controller.signal);
  });
});

describe('credentials', () => {
  it('omits X-API-Key and Authorization when no key or token is provided', async () => {
    const { client, lastCall } = setup();
    await client.get('/x');
    const { headers } = lastCall();
    expect(headers.has('X-API-Key')).toBe(false);
    expect(headers.has('Authorization')).toBe(false);
    expect(headers.get('Accept')).toBe('application/json');
  });

  it('sends the publishable key and the bearer token when provided', async () => {
    const { client, lastCall } = setup({ getApiKey: () => PK, getAccessToken: () => 'jwt-abc' });
    await client.get('/x');
    const { headers } = lastCall();
    expect(headers.get('X-API-Key')).toBe(PK);
    expect(headers.get('Authorization')).toBe('Bearer jwt-abc');
  });

  it('lets an explicit header win over the providers', async () => {
    const { client, lastCall } = setup({ getApiKey: () => PK, getAccessToken: () => 'jwt-abc' });
    await client.get('/x', { headers: { Authorization: 'Bearer challenge-token', 'X-API-Key': 'pk_other' } });
    const { headers } = lastCall();
    expect(headers.get('Authorization')).toBe('Bearer challenge-token');
    expect(headers.get('X-API-Key')).toBe('pk_other');
  });

  it('refuses secret keys and secret headers before any request', async () => {
    const { fetchImpl } = setup();
    const cases = [
      { getApiKey: () => 'sk_3f2c9a1e_secret' },
      { getApiKey: () => 'not-a-publishable-key' },
      { getAccessToken: () => 'sk_3f2c9a1e_secret' },
      { headers: { Authorization: 'Bearer sk_3f2c9a1e_secret' } },
      { headers: { 'X-Secret-Key': 'anything' } },
      { headers: { 'X-API-Secret': 'anything' } },
    ];
    for (const { headers, ...options } of cases) {
      const client = createApiClient({ fetchImpl, ...options });
      await expect(client.get('/x', { headers })).rejects.toThrow(/Refusing/);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('onUnauthorized', () => {
  const unauthorized = () => respond(401, { data: null, meta: null, errors: [{ code: 'UNAUTHORIZED', message: 'Expired' }] });

  it('is called with the token that was sent when a 401 answers it', async () => {
    const onUnauthorized = vi.fn();
    const { client } = setup({ response: unauthorized(), getAccessToken: () => 'jwt-abc', onUnauthorized });
    const error = await failure(client.get('/x'));
    expect(error.kind).toBe(ErrorKind.UNAUTHORIZED);
    expect(onUnauthorized).toHaveBeenCalledWith({ accessToken: 'jwt-abc' });
  });

  it('is not called when the 401 answered a request without the session token', async () => {
    const onUnauthorized = vi.fn();
    const anonymous = setup({ response: unauthorized(), onUnauthorized });
    await failure(anonymous.client.get('/x'));
    const challenge = setup({ response: unauthorized(), getAccessToken: () => 'jwt-abc', onUnauthorized });
    await failure(challenge.client.get('/x', { headers: { Authorization: 'Bearer challenge-token' } }));
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('does not replace the request error when the hook throws', async () => {
    const { client } = setup({
      response: unauthorized(),
      getAccessToken: () => 'jwt-abc',
      onUnauthorized: () => {
        throw new Error('hook failed');
      },
    });
    const error = await failure(client.get('/x'));
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error.kind).toBe(ErrorKind.UNAUTHORIZED);
  });
});
