// Sign-in routes for development and tests. Fictional data only.
// - BUILT (backend E02-T25, IAM SAD §16, backend ADR-049 D2, D3, ADR-068; flag `IAM_ZALO_MINI_APP_ENABLED`):
//   `POST /auth/zalo-mini-app` `{accessToken, phoneToken?, deviceToken?}` → `LoginResponse`. Every
//   `AUTHENTICATED` answer carries a `sessionToken` and `sessionExpiresAt`, and a `deviceToken` is returned once
//   when a device is registered, but not when a presented one is upgraded in place (ADR-068 D2). The new-device rules follow IAM SAD (V032): an identity with a verified
//   phone needs a trusted device token or a matching phone token, else `DEVICE_VERIFICATION_PENDING`.
// - BUILT (backend E06-T13): `POST /me/customer` with a session returns the caller's customer (`201` the first
//   time, then `200`); `403` with only the key.
//
// Stand-in tokens: the Zalo access token names the Zalo user (`zat_<user>`); `zat_expired` is refused (`401`),
// `zat_unreachable` gives `503` (Zalo down), `zat_mfa` an identity with TOTP. A phone token is
// `pht_<9 digits>` for the fictional number +84<digits>; `pht_invalid` gives `400 VALIDATION_ERROR` with the message `invalidPhoneToken`, as the built route does.
// `MOCK_TAKEN_PHONE_TOKEN` is the phone of another identity (the buyer's Google account), so it yields
// `accountLinkAvailable`.

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const bearerOf = (headers) => /^Bearer (\S+)$/.exec(headers.get('Authorization') ?? '')?.[1] ?? null;

export const MOCK_TAKEN_PHONE_TOKEN = 'pht_900000001';

export function authRoutes() {
  let sequence = 0;
  const next = (prefix) => `${prefix}_${(sequence += 1)}_${Math.random().toString(36).slice(2, 10)}`;
  /** Zalo user → identity `{ id, phone, mfa }`; another identity (not Zalo) already holds the taken phone. */
  const identities = new Map();
  const phoneOwners = new Map([[`+84${MOCK_TAKEN_PHONE_TOKEN.slice(4)}`, 'idn_google']]);
  /** device token → `{ identityId, trusted }` */
  const devices = new Map();
  /** session token → identity ID */
  const sessions = new Map();
  /** identity ID → customer ID */
  const customers = new Map();

  const identityFor = (user) => {
    if (!identities.has(user)) identities.set(user, { id: `idn_${user}`, phone: null, mfa: user === 'mfa' });
    return identities.get(user);
  };
  const authenticated = (identity, extra) => {
    const sessionToken = next('ses_mock');
    sessions.set(sessionToken, identity.id);
    return { body: envelope({ state: 'AUTHENTICATED', sessionToken, sessionExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(), phoneVerificationRequired: identity.phone === null, accountLinkAvailable: false, ...extra }) };
  };
  const newDevice = (identity, trusted) => {
    const deviceToken = next('dev_mock');
    devices.set(deviceToken, { identityId: identity.id, trusted });
    return deviceToken;
  };

  return {
    'POST /auth/zalo-mini-app': ({ body }) => {
      const accessToken = body?.accessToken;
      if (!isText(accessToken)) return failure(400, 'VALIDATION', 'accessToken must not be blank');
      if (accessToken === 'zat_unreachable') return failure(503, 'SERVICE_UNAVAILABLE', 'Zalo is unreachable');
      const user = /^zat_([a-z0-9]+)$/.exec(accessToken)?.[1];
      if (!user || user === 'expired') return failure(401, 'UNAUTHORIZED', 'The Zalo access token was refused');
      const identity = identityFor(user);
      const device = isText(body.deviceToken) ? devices.get(body.deviceToken) : null;
      const ownDevice = device && device.identityId === identity.id ? body.deviceToken : null;

      let phone = null;
      if (body.phoneToken !== undefined && body.phoneToken !== null) {
        const digits = /^pht_(\d{9})$/.exec(String(body.phoneToken))?.[1];
        if (!digits) return failure(400, 'VALIDATION_ERROR', 'invalidPhoneToken');
        phone = `+84${digits}`;
      }
      if (identity.mfa) return { body: envelope({ state: 'MFA_PENDING', challengeToken: next('mfa_mock') }) };

      // The phone (backend ADR-049 D3): recorded when the identity has none and nobody else holds it.
      let accountLinkAvailable = false;
      let phoneProves = false;
      if (phone) {
        const owner = phoneOwners.get(phone);
        if (identity.phone === phone) phoneProves = true;
        else if (identity.phone === null && !owner) {
          identity.phone = phone;
          phoneOwners.set(phone, identity.id);
          phoneProves = true;
        } else if (owner && owner !== identity.id) accountLinkAvailable = true;
      }

      if (identity.phone === null) {
        // No verified phone: signed in, the device registered unverified (its token returned once).
        return authenticated(identity, { accountLinkAvailable, ...(ownDevice ? {} : { deviceToken: newDevice(identity, false) }) });
      }
      if (phoneProves) {
        // The phone token proves the phone: this device becomes trusted.
        if (ownDevice) {
          devices.get(ownDevice).trusted = true;
          return authenticated(identity, {});
        }
        return authenticated(identity, { deviceToken: newDevice(identity, true) });
      }
      if (ownDevice && devices.get(ownDevice).trusted) return authenticated(identity, {});
      return { body: envelope({ state: 'DEVICE_VERIFICATION_PENDING', challengeToken: next('dvp_mock'), phoneVerificationRequired: false, accountLinkAvailable }) };
    },

    'POST /me/customer': ({ headers }) => {
      const token = bearerOf(headers);
      if (!token) return failure(403, 'FORBIDDEN', 'A signed-in buyer is required');
      const identityId = sessions.get(token) ?? `idn_session_${token.slice(-8)}`;
      const created = !customers.has(identityId);
      if (created) customers.set(identityId, `cus_mock_${customers.size + 1}`);
      return { status: created ? 201 : 200, body: envelope({ id: customers.get(identityId), hasAccount: true }) };
    },
  };
}
