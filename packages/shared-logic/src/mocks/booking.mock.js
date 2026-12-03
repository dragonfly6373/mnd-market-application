// Booking routes for development and tests (ADR-017, E05-T01). Fictional data only. They mirror the BUILT backend
// (Booking SAD §8; backend E17-T04, T10, T12, T13), including its refusals with the additive `reason`:
// - `GET /booking/resources/:resourceId/availability`: a key or a person; `channelId` required (`400 channelRequired`);
//   the window is at most 31 days (`400 invalidWindow`); `regionId` adds a price per slot (`400 unknownRegion`,
//   `422 regionNotServed` with the reason); an unknown resource is a plain `404`.
//   Seeded resources: `res_mock_court` (hourly slots, one of them full, one with a markdown price, one needing
//   two participants) and `res_mock_empty` (no slot).
// - `GET /booking/me/bookings`: a person; newest slot first, `status` filter (`400 invalidStatus`), paging with
//   `limit` at most 50 (`400 invalidPaging`); rows carry `title` and `storeId` (E17-T13).
// - `GET /booking/variants/resources?variantIds=a,b&channelId=` (R35, built: backend E17-T14, ADR-075 §5; ADR-019): a key or a person;
//   `variantIds` 1 to 50 (`400 invalidVariantIds`, duplicates ignored); one entry per bookable variant
//   `{variantId, resourceId, kind, durationMinutes}` with `kind` as stored (`FACILITY`), an ordinary or unknown variant ABSENT;
//   a `channelId` the mock does not know is `200 []`; `Cache-Control: public, max-age=60` (not mocked).
//   The one bookable variant is MOCK_BOOKING_VARIANT, listed on the stall page of `stl_mock_lunch` (listings.mock.js).
// The cart line's `booking` (R31, E07-T25) is built and mocked in carts.mock.js.
const KNOWN_CHANNELS = new Set(['sc_mock_ehome3', 'sc_mock_sunview', 'sc_mock_cityland', 'sc_mock_ehome5']);
const envelope = (data, meta = null) => ({ data, meta, errors: [] });
const failure = (status, code, message, reason = null) => ({ status, body: { data: null, meta: null, errors: [{ code, message, ...(reason ? { reason } : {}) }] } });
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');
const NOW = '2026-11-23T05:30:00Z';
const STATUSES = ['CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW', 'CANCELED'];
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const SERVED_REGION = 'reg_mock_vn';
const UNSERVED_REGION = 'reg_mock_far';

const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');

/** The slots of `res_mock_court` from the next full hour of `now`: 17:00-22:00 market time is not modelled, hourly for 3 days. */
function courtSlots(nowMs) {
  const start = Math.ceil(nowMs / HOUR_MS) * HOUR_MS;
  const slots = [];
  for (let i = 0; i < 72; i += 1) {
    const startsAt = start + i * HOUR_MS;
    slots.push({ slotId: `slot_mock_${i}`, startsAt, endsAt: startsAt + HOUR_MS, remaining: i === 1 ? 0 : i === 0 ? 3 : 2, minParticipants: i === 2 ? 2 : null, markdown: i === 3 });
  }
  return slots;
}

/** One slot of `res_mock_court` by its ID at `nowMs`, or null: the cart mock holds slots with it (E05-T03). */
export const courtSlot = (slotId, nowMs) => courtSlots(nowMs).find((s) => s.slotId === slotId) ?? null;

/**
 * The one bookable variant of the mocks (its lookup entry is R35, built), sold by `stl_mock_lunch`
 * and held with a `slotId` of `res_mock_court`. The cart mock holds it (E05-T03), the order mock lists it (E05-T04).
 */
export const MOCK_BOOKING_VARIANT = { variantId: 'var_mock_court_hour', productId: 'p_mock_court', stallId: 'stl_mock_lunch', title: 'Sân cầu lông', variantTitle: '1 giờ', amount: 150000 };

const price = (slot) => ({ amount: slot.markdown ? 120000 : 150000, currencyCode: 'VND', source: slot.markdown ? 'MARKDOWN' : 'BASE', discountBp: slot.markdown ? 2000 : null, nextChangeAt: null });

/** The seeded bookings of the signed-in buyer at `nowMs` (the lifecycle mock reads them by ID, R36). */
export function mockBookings(nowMs) {
  return bookings(nowMs);
}

function bookings(nowMs) {
  const rows = [];
  for (let i = 0; i < 26; i += 1) {
    const startsAt = nowMs + (13 - i) * DAY_MS;
    const status = i < 13 ? 'CONFIRMED' : STATUSES[(i % 4) + 1];
    rows.push({ instanceId: `bk_mock_${i}`, orderId: `order_mock_past_${(i % 6) + 1}`, slotId: `slot_old_${i}`, resourceId: 'res_mock_court', startsAt: iso(startsAt), endsAt: iso(startsAt + HOUR_MS), quantity: (i % 3) + 1, status, title: i === 5 ? null : 'Sân cầu lông 1 giờ', storeId: 'st_mock_lunch' });
  }
  return rows;
}

// `decorate(row, nowMs)` adds the R36 lifecycle fields (booking-lifecycle.mock.js); without it a row is the built backend's as is.
export function bookingRoutes({ now, decorate = (row) => row } = {}) {
  const clock = () => (typeof now === 'function' ? now() : new Date(NOW)).getTime();
  return {
    'GET /booking/resources/:resourceId/availability': ({ params, query, headers }) => {
      if (!bearer(headers) && !headers.get('X-API-Key')) return failure(401, 'UNAUTHORIZED', 'A key is required');
      if (!query.get('channelId')) return failure(400, 'BAD_REQUEST', 'channelId is required', 'channelRequired');
      const nowMs = clock();
      const from = query.get('from') ? Date.parse(query.get('from')) : nowMs;
      const to = query.get('to') ? Date.parse(query.get('to')) : Math.max(from, nowMs) + 7 * DAY_MS;
      const start = Math.max(from, nowMs);
      if (!Number.isFinite(from) || !Number.isFinite(to) || to <= start || to > start + 31 * DAY_MS) return failure(400, 'BAD_REQUEST', 'to must be after from, and the window at most 31 days', 'invalidWindow');
      if (!['res_mock_court', 'res_mock_empty'].includes(params.resourceId)) return failure(404, 'NOT_FOUND', 'Resource not found');
      if (query.get('regionId') && query.get('regionId') !== SERVED_REGION && query.get('regionId') !== UNSERVED_REGION) return failure(400, 'BAD_REQUEST', 'The region is not known', 'unknownRegion');
      if (query.get('regionId') === UNSERVED_REGION) return failure(422, 'UNPROCESSABLE_ENTITY', 'The region is not served', 'regionNotServed');
      const open = params.resourceId === 'res_mock_empty' ? [] : courtSlots(nowMs).filter((s) => s.startsAt >= start && s.startsAt < to);
      return {
        body: envelope(open.map((s) => ({ slotId: s.slotId, startsAt: iso(s.startsAt), endsAt: iso(s.endsAt), remaining: s.remaining, minParticipants: s.minParticipants, price: query.get('regionId') ? price(s) : null }))),
      };
    },
    // R35 (built, backend E17-T14): bookable variants only; a channel the key cannot reach answers an empty list.
    'GET /booking/variants/resources': ({ query, headers }) => {
      if (!bearer(headers) && !headers.get('X-API-Key')) return failure(401, 'UNAUTHORIZED', 'A key is required');
      const ids = [...new Set((query.get('variantIds') ?? '').split(',').map((id) => id.trim()).filter(Boolean))];
      if (ids.length === 0 || ids.length > 50) return failure(400, 'VALIDATION_ERROR', 'variantIds must hold 1 to 50 IDs', 'invalidVariantIds');
      if (query.get('channelId') && !KNOWN_CHANNELS.has(query.get('channelId'))) return { body: envelope([]) };
      return { body: envelope(ids.filter((id) => id === MOCK_BOOKING_VARIANT.variantId).map((variantId) => ({ variantId, resourceId: 'res_mock_court', kind: 'FACILITY', durationMinutes: 60 }))) };
    },
    'GET /booking/me/bookings': ({ query, headers }) => {
      if (!bearer(headers)) return failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required');
      const page = query.get('page') === null ? 0 : Number(query.get('page'));
      const limit = query.get('limit') === null ? 20 : Number(query.get('limit'));
      if (!Number.isInteger(page) || page < 0 || !Number.isInteger(limit) || limit < 1 || limit > 50) return failure(400, 'BAD_REQUEST', 'page must be 0 or more and limit between 1 and 50', 'invalidPaging');
      if (query.get('status') && !STATUSES.includes(query.get('status'))) return failure(400, 'BAD_REQUEST', 'Unknown status', 'invalidStatus');
      const all = bookings(clock()).map((row) => decorate(row, clock())).filter((b) => !query.get('status') || b.status === query.get('status')).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
      return { body: envelope(all.slice(page * limit, page * limit + limit), { total: all.length, page, limit, cursor: null }) };
    },
  };
}
