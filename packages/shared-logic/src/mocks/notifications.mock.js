// Web Push routes for development and tests (E02-T12). Fictional data only.
// - BUILT (backend ADR-050 D4, D5; E15-T08; flag `STORE_WEBPUSH_ENABLED`): `GET /notifications/web-push/vapid-public-key`
//   → `{ publicKey }`, `503` with the channel off; `POST /me/push-subscriptions` `{ endpoint, keys: { p256dh, auth } }`
//   → `201` `{ id, createdAt }`, idempotent on the endpoint, at most 10 per buyer (`409`), `400` for a bad endpoint or
//   keys; `DELETE /me/push-subscriptions/{id}` (`204`, `404` when unknown); `GET`/`PUT /me/notification-preferences`
//   `{ channels: [{ channel: 'web_push', optedOut }] }` / `{ channel, optedOut }`, opted in by default; the channel `promotions` (backend ADR-085 B4) is opted out until the buyer opts in.
// The mock key is a valid base64url P-256 point shape (65 bytes), fictional: it signs nothing.

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');
const signedIn = (headers) => (bearer(headers) ? null : failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required'));

export const MOCK_VAPID_PUBLIC_KEY = 'BAMGCQwPEhUYGx4hJCcqLTAzNjk8P0JFSEtOUVRXWl1gY2ZpbG9ydXh7foGEh4qNkJOWmZyfoqWoq66xtLe6vcA';
export const MAX_MOCK_SUBSCRIPTIONS = 10;

/** @param {{ enabled?: boolean }} [options] `enabled: false` is a backend with the channel off (no key). */
export function notificationRoutes({ enabled = true } = {}) {
  let sequence = 0;
  /** endpoint → ID */
  const subscriptions = new Map();
  let optedOut = false;
  // `promotions` is opt-in: no row means opted out (backend ADR-085 B4); the answer lists it as `optedOut: true` until the buyer opts in.
  let promotionsOptedOut = true;
  const channels = () => [{ channel: 'web_push', optedOut }, { channel: 'promotions', optedOut: promotionsOptedOut }];
  return {
    'GET /notifications/web-push/vapid-public-key': () => (enabled ? { body: envelope({ publicKey: MOCK_VAPID_PUBLIC_KEY }) } : failure(503, 'SERVICE_UNAVAILABLE', 'Web Push is not available')),
    'POST /me/push-subscriptions': ({ headers, body }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const endpoint = typeof body?.endpoint === 'string' ? body.endpoint : '';
      if (!/^https:\/\//.test(endpoint) || !body?.keys?.p256dh || !body?.keys?.auth) return failure(400, 'VALIDATION_ERROR', 'endpoint: must be an https push service address');
      if (!subscriptions.has(endpoint)) {
        if (subscriptions.size >= MAX_MOCK_SUBSCRIPTIONS) return failure(409, 'DOMAIN_CONFLICT', 'Too many subscriptions');
        subscriptions.set(endpoint, `psub_${(sequence += 1)}`);
      }
      return { status: 201, body: envelope({ id: subscriptions.get(endpoint), createdAt: new Date(0).toISOString() }) };
    },
    'DELETE /me/push-subscriptions/:id': ({ headers, params }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const entry = [...subscriptions].find(([, id]) => id === params.id);
      if (!entry) return failure(404, 'NOT_FOUND', 'Subscription was not found');
      subscriptions.delete(entry[0]);
      return { status: 204, body: null };
    },
    'GET /me/notification-preferences': ({ headers }) => signedIn(headers) ?? { body: envelope({ channels: channels() }) },
    'PUT /me/notification-preferences': ({ headers, body }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      if ((body?.channel !== 'web_push' && body?.channel !== 'promotions') || typeof body.optedOut !== 'boolean') return failure(400, 'VALIDATION_ERROR', 'Unknown channel or opt-out');
      if (body.channel === 'promotions') promotionsOptedOut = body.optedOut;
      else optedOut = body.optedOut;
      return { body: envelope({ channels: channels() }) };
    },
  };
}
