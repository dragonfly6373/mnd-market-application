// Contact phone routes for development and tests, following the BUILT store contract (E06-T09, `CustomerContactPhoneController`) and the
// IAM phone verification (`POST /auth/phone-verification`, IAM SAD §9.1). Fictional data only. IAM session only (an API key alone is `403`).
// - `GET|POST /customers/:customerId/contact-phones`, `PUT|DELETE …/:id`, `PUT …/:id/primary`, `POST …/:id/phone-verification`: at most two
//   numbers per type (`409` on the third), one primary per type, an unverified number flagged `unverified`, the type immutable on update (`400`),
//   `404` for an unknown contact, a link `409` until the number was verified. The store's refusals carry no `reason`.
// - `POST /auth/phone-verification` `{ phoneNumber, kind: 'CONTACT' }` → challenge (5 minutes); a number that is not a Vietnamese mobile is `400`;
//   a third send for one number in five minutes is `429`. `POST /auth/phone-verification/completion` `{ challengeId, code }`: `MOCK_CONTACT_CODE`
//   verifies; a wrong code is `400` `invalidCode` (the third wrong one kills the challenge); an old one is `410` `codeExpired`.
// Sentinel number: `MOCK_CONTACT_UNDELIVERABLE_PHONE` gives `503` on send (Zalo down).
import { normalizeVnMobile } from '../contact-phones/contact-phones.js';

export const MOCK_CONTACT_CODE = '246810';
export const MOCK_CONTACT_UNDELIVERABLE_PHONE = '+84900000503';
const CODE_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const MAX_SENDS = 2;

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message, reason = null) => ({ status, body: { data: null, meta: null, errors: [{ code, message, ...(reason ? { reason } : {}) }] } });
const bearerOf = (headers) => /^Bearer (\S+)$/.exec(headers.get('Authorization') ?? '')?.[1] ?? null;
const signedIn = (headers) => (bearerOf(headers) ? null : failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required'));

/** @param {{ now?: () => number }} options */
export function contactPhoneRoutes({ now = () => Date.now() } = {}) {
  let sequence = 0;
  /** customerId → contacts in creation order */
  const book = new Map();
  /** bearer → verified numbers */
  const verified = new Map();
  const challenges = new Map();
  const sends = new Map();
  const listOf = (customerId) => book.get(customerId) ?? [];
  const view = (customerId, c) => ({ id: c.id, customerId, contactType: c.contactType, name: c.name, relationship: c.relationship ?? null, phone: c.phone, primary: c.primary, unverified: !c.verified, phoneVerificationId: c.verified ? `ver_${c.id}` : null, phoneVerifiedAt: c.verified ? '2026-12-04T05:00:00Z' : null });
  const valid = (body) => body && ['EMERGENCY', 'NOTIFICATION'].includes(body.contactType) && typeof body.name === 'string' && body.name.trim() !== '' && body.name.length <= 200 && (body.relationship ?? '').length <= 100 && /^\+?[0-9]{8,15}$/.test(body.phone ?? '');
  const isVerified = (headers, phone) => verified.get(bearerOf(headers))?.has(phone) ?? false;
  const find = ({ params }) => listOf(params.customerId).find((c) => c.id === params.id);
  const demote = (customerId, type, keep) => listOf(customerId).forEach((c) => { if (c.contactType === type && c.id !== keep) c.primary = false; });
  return {
    'GET /customers/:customerId/contact-phones': ({ params, headers }) => signedIn(headers) ?? { body: envelope(listOf(params.customerId).map((c) => view(params.customerId, c))) },
    'POST /customers/:customerId/contact-phones': ({ params, headers, body }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      if (!valid(body)) return failure(400, 'VALIDATION_ERROR', 'Invalid contact phone');
      const sameType = listOf(params.customerId).filter((c) => c.contactType === body.contactType);
      if (sameType.length >= 2) return failure(409, 'DOMAIN_CONFLICT', 'At most 2 contact phones of one type are allowed');
      sequence += 1;
      const primary = sameType.length === 0 || body.primary === true;
      if (primary) demote(params.customerId, body.contactType, null);
      const contact = { id: `cph_mock_${sequence}`, contactType: body.contactType, name: body.name.trim(), relationship: body.relationship?.trim() || null, phone: body.phone, primary, verified: isVerified(headers, normalizeVnMobile(body.phone) ?? body.phone) };
      book.set(params.customerId, [...listOf(params.customerId), contact]);
      return { status: 201, body: envelope(view(params.customerId, contact)) };
    },
    'PUT /customers/:customerId/contact-phones/:id': (request) => {
      const denied = signedIn(request.headers);
      if (denied) return denied;
      const contact = find(request);
      if (!contact) return failure(404, 'NOT_FOUND', 'Contact phone was not found for this customer');
      if (!valid(request.body)) return failure(400, 'VALIDATION_ERROR', 'Invalid contact phone');
      if (request.body.contactType !== contact.contactType) return failure(400, 'VALIDATION_ERROR', 'contactType: cannot be changed');
      const changed = request.body.phone !== contact.phone;
      Object.assign(contact, { name: request.body.name.trim(), relationship: request.body.relationship?.trim() || null, phone: request.body.phone });
      if (changed) contact.verified = isVerified(request.headers, request.body.phone);
      if (request.body.primary === true && !contact.primary) {
        demote(request.params.customerId, contact.contactType, contact.id);
        contact.primary = true;
      }
      return { body: envelope(view(request.params.customerId, contact)) };
    },
    'PUT /customers/:customerId/contact-phones/:id/primary': (request) => {
      const denied = signedIn(request.headers);
      if (denied) return denied;
      const contact = find(request);
      if (!contact) return failure(404, 'NOT_FOUND', 'Contact phone was not found for this customer');
      demote(request.params.customerId, contact.contactType, contact.id);
      contact.primary = true;
      return { body: envelope(view(request.params.customerId, contact)) };
    },
    'DELETE /customers/:customerId/contact-phones/:id': (request) => {
      const denied = signedIn(request.headers);
      if (denied) return denied;
      const contact = find(request);
      if (!contact) return failure(404, 'NOT_FOUND', 'Contact phone was not found for this customer');
      const rest = listOf(request.params.customerId).filter((c) => c !== contact);
      book.set(request.params.customerId, rest);
      const next = rest.find((c) => c.contactType === contact.contactType);
      if (contact.primary && next) next.primary = true;
      return { status: 204, body: null };
    },
    'POST /customers/:customerId/contact-phones/:id/phone-verification': (request) => {
      const denied = signedIn(request.headers);
      if (denied) return denied;
      const contact = find(request);
      if (!contact) return failure(404, 'NOT_FOUND', 'Contact phone was not found for this customer');
      if (!isVerified(request.headers, normalizeVnMobile(contact.phone) ?? contact.phone)) return failure(409, 'DOMAIN_CONFLICT', 'Contact phone has not been verified by this identity');
      contact.verified = true;
      return { body: envelope(view(request.params.customerId, contact)) };
    },
    'POST /auth/phone-verification': ({ headers, body }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const phone = normalizeVnMobile(body?.phoneNumber);
      if (!phone || body?.kind !== 'CONTACT') return failure(400, 'VALIDATION_ERROR', 'Only Vietnamese mobile numbers can be verified');
      const recent = (sends.get(phone) ?? []).filter((at) => now() - at < CODE_TTL_MS);
      if (recent.length >= MAX_SENDS) return failure(429, 'RATE_LIMITED', 'Too many codes requested');
      if (phone === MOCK_CONTACT_UNDELIVERABLE_PHONE) return failure(503, 'SERVICE_UNAVAILABLE', 'The code could not be sent');
      sends.set(phone, [...recent, now()]);
      sequence += 1;
      const id = `chal_contact_${sequence}`;
      challenges.set(id, { phone, bearer: bearerOf(headers), at: now(), attempts: 0 });
      return { body: envelope({ challengeId: id, phoneNumber: phone, kind: 'CONTACT', expiresAt: new Date(now() + CODE_TTL_MS).toISOString() }) };
    },
    'POST /auth/phone-verification/completion': ({ headers, body }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const challenge = challenges.get(body?.challengeId);
      if (!challenge || challenge.bearer !== bearerOf(headers) || challenge.attempts >= MAX_ATTEMPTS) return failure(400, 'VALIDATION_ERROR', 'Invalid code', 'invalidCode');
      if (now() >= challenge.at + CODE_TTL_MS) return failure(410, 'GONE', 'This code has expired', 'codeExpired');
      if (body.code !== MOCK_CONTACT_CODE) {
        challenge.attempts += 1;
        return failure(400, 'VALIDATION_ERROR', 'Invalid code', 'invalidCode');
      }
      challenges.delete(body.challengeId);
      verified.set(challenge.bearer, new Set([...(verified.get(challenge.bearer) ?? []), challenge.phone]));
      return { body: envelope({ verificationId: `ver_${challenge.phone.slice(-4)}`, phoneNumber: challenge.phone, kind: 'CONTACT', verifiedAt: new Date(now()).toISOString() }) };
    },
  };
}
