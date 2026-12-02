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
// `pht_<9 digits>` for the fictional number +84<digits>; `pht_invalid` gives `400 VALIDATION_ERROR` with the message and `reason` `invalidPhoneToken` (backend ADR-070).
// `MOCK_TAKEN_PHONE_TOKEN` is the phone of another identity (the buyer's Google account), so it yields
// `accountLinkAvailable`.
//
// - BUILT (backend E02-T26, IAM SAD §16, backend ADR-049 D4; flag on): `POST /auth/identity-link` `{accessToken,
//   phoneToken}` (bearer = the Zalo-only session) → `{challengeId, maskedPhone, expiresAt}`; `POST
//   /auth/identity-link/completion` `{challengeId, code}` → `{authIdentityId, signInAgain: true}`. The code is
//   MOCK_LINK_CODE, valid 5 minutes, 3 wrong codes kill the challenge, a new request within 60 s is `429`. Refusals
//   carry the built `reason` (backend ADR-070, ADR-071): `holdsRole`, `noPhoneHolder`, `targetHasZalo`,
//   `codeAlreadyUsed`, `codeExpired` and `invalidCode`. Sentinel Zalo users: `zat_linkoff`
//   (`404`), `zat_otpdown` (`503`), `zat_role` (`409` role). `MOCK_LINKED_ZALO_PHONE_TOKEN` is a phone whose account
//   already has a Zalo identity (`409`); a phone nobody holds is `409` "No account holds this phone".

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message, reason) => ({ status, body: { data: null, meta: null, errors: [{ code, message, ...(reason ? { reason } : {}) }] } });
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const bearerOf = (headers) => /^Bearer (\S+)$/.exec(headers.get('Authorization') ?? '')?.[1] ?? null;

export const MOCK_TAKEN_PHONE_TOKEN = 'pht_900000001';
export const MOCK_LINKED_ZALO_PHONE_TOKEN = 'pht_900000002';
export const MOCK_LINK_CODE = '123456';
const CODE_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 3;

export function authRoutes() {
  let sequence = 0;
  const next = (prefix) => `${prefix}_${(sequence += 1)}_${Math.random().toString(36).slice(2, 10)}`;
  /** Zalo user → identity `{ id, phone, mfa }`; another identity (not Zalo) already holds the taken phone. */
  const identities = new Map();
  const phoneOwners = new Map([
    [`+84${MOCK_TAKEN_PHONE_TOKEN.slice(4)}`, 'idn_google'],
    [`+84${MOCK_LINKED_ZALO_PHONE_TOKEN.slice(4)}`, 'idn_other'],
  ]);
  /** challenge ID → `{ identityId, targetId, phone, createdAt, attempts, used }` */
  const challenges = new Map();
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
  const userOf = (identityId) => [...identities.entries()].find(([, identity]) => identity.id === identityId)?.[0];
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
        if (!digits) return failure(400, 'VALIDATION_ERROR', 'invalidPhoneToken', 'invalidPhoneToken');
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

    'POST /auth/identity-link': ({ body, headers }) => {
      const session = bearerOf(headers);
      const identityId = session ? sessions.get(session) : null;
      if (!identityId) return failure(401, 'UNAUTHORIZED', 'An authenticated IAM identity is required');
      const user = userOf(identityId);
      if (user === 'linkoff') return failure(404, 'NOT_FOUND', 'Not found');
      if (!isText(body?.accessToken) || !isText(body?.phoneToken)) return failure(400, 'VALIDATION_ERROR', 'accessToken: must not be blank');
      if (body.accessToken !== `zat_${user}`) return failure(401, 'UNAUTHORIZED', 'Invalid credentials');
      const digits = /^pht_(\d{9})$/.exec(String(body.phoneToken))?.[1];
      if (!digits) return { status: 400, body: { data: null, meta: null, errors: [{ code: 'VALIDATION_ERROR', message: 'invalidPhoneToken', reason: 'invalidPhoneToken' }] } };
      const phone = `+84${digits}`;
      const holder = phoneOwners.get(phone);
      if (user === 'role') return failure(409, 'DOMAIN_CONFLICT', 'An identity with a role cannot be linked', 'holdsRole');
      if (!holder || holder === identityId) return failure(409, 'DOMAIN_CONFLICT', 'No account holds this phone', 'noPhoneHolder');
      if (holder === 'idn_other') return failure(409, 'DOMAIN_CONFLICT', 'The account is already linked to a Zalo identity', 'targetHasZalo');
      if (user === 'otpdown') return failure(503, 'SERVICE_UNAVAILABLE', 'OTP delivery is unavailable');
      const now = Date.now();
      if ([...challenges.values()].some((c) => c.identityId === identityId && now - c.createdAt < RESEND_COOLDOWN_MS)) {
        return failure(429, 'TOO_MANY_REQUESTS', 'A code was sent recently. Wait before requesting another');
      }
      const challengeId = next('otp_mock');
      challenges.set(challengeId, { identityId, targetId: holder, phone, createdAt: now, attempts: 0, used: false });
      return { body: envelope({ challengeId, maskedPhone: `${phone.slice(0, 3)}${'*'.repeat(phone.length - 6)}${phone.slice(-3)}`, expiresAt: new Date(now + CODE_TTL_MS).toISOString() }) };
    },

    'POST /auth/identity-link/completion': ({ body, headers }) => {
      const session = bearerOf(headers);
      const identityId = session ? sessions.get(session) : null;
      if (!identityId) return failure(401, 'UNAUTHORIZED', 'An authenticated IAM identity is required');
      if (!isText(body?.challengeId) || !isText(body?.code)) return failure(400, 'VALIDATION_ERROR', 'code: must not be blank');
      const challenge = challenges.get(body.challengeId);
      if (!challenge || challenge.identityId !== identityId) return failure(400, 'VALIDATION_ERROR', 'Invalid code', 'invalidCode');
      if (challenge.used) return failure(409, 'DOMAIN_CONFLICT', 'This code has already been used', 'codeAlreadyUsed');
      if (Date.now() >= challenge.createdAt + CODE_TTL_MS) return failure(410, 'GONE', 'This code has expired', 'codeExpired');
      if (challenge.attempts >= MAX_ATTEMPTS) return failure(400, 'VALIDATION_ERROR', 'Invalid code', 'invalidCode');
      if (body.code !== MOCK_LINK_CODE) {
        challenge.attempts += 1;
        return failure(400, 'VALIDATION_ERROR', 'Invalid code', 'invalidCode');
      }
      challenge.used = true;
      // The Zalo provider identity moves to the existing identity; the Zalo-only identity and its sessions end.
      const user = userOf(identityId);
      for (const [token, owner] of sessions) if (owner === identityId) sessions.delete(token);
      for (const [token, device] of devices) if (device.identityId === identityId) devices.delete(token);
      identities.set(user, { id: challenge.targetId, phone: challenge.phone, mfa: false });
      return { body: envelope({ authIdentityId: challenge.targetId, signInAgain: true }) };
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
