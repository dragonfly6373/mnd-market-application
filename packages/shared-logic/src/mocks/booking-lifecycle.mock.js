// Mock of the BUILT R36 contract (backend ADR-082, `BookingBuyerController`; notice `MARKET-NOTICE-2026-12-03-booking-buyer-lifecycle`): the
// buyer's cancel, reschedule, waitlist and reminder-preference routes, and the additive fields of `GET /booking/me/bookings` rows.
// It enforces `booking-policy.js` (the user-approved values, which equal the backend's `store.booking.lifecycle.*`). State lives in
// a ledger made per mock fetch (`createBookingLedger`), so each call (each test) starts clean.
import { BOOKING_POLICY, RefundMode } from '../booking/booking-policy.js';
import { courtSlot, mockBookings } from './booking.mock.js';

const MINUTE_MS = 60 * 1000;
const envelope = (data, meta = null) => ({ data, meta, errors: [] });
const failure = (status, code, message, reason = null) => ({ status, body: { data: null, meta: null, errors: [{ code, message, ...(reason ? { reason } : {}) }] } });
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const SIGN_IN = () => failure(401, 'UNAUTHORIZED', 'A signed-in buyer is required');
/** The mock's one price per booking hour (`MOCK_BOOKING_VARIANT.amount`, 150000 VND); a markdown slot costs less (priceDiffers). */
const BOOKED_PRICE = 150000;

/** The backend's cap of live waitlist entries per person (backend ADR-082, notice D). confirmed by user decision 2026-12-03 (E). */
export const WAITLIST_LIMIT = 20;
const LIVE = ['WAITING', 'NOTIFIED', 'OFFERED'];

export function createBookingLedger({ policy = BOOKING_POLICY } = {}) {
  const canceled = new Map(); // instanceId -> { canceledBy, refundState }
  const moved = new Map(); // instanceId -> { slotId, startsAt, endsAt }
  const changes = new Map(); // instanceId -> count
  const waitlist = []; // newest last
  let sequence = 0;
  let preferences = { enabled: policy.reminders.defaultEnabled, leadMinutes: [...policy.reminders.defaultLeadMinutes], channels: [...policy.reminders.channels] };

  const refundState = () => (policy.refundMode === RefundMode.AUTOMATIC ? 'refunded' : policy.refundMode === RefundMode.STAFF ? 'pending' : 'none');

  /** A my-bookings row with the R36 fields, from the ledger and the clock. */
  function decorate(row, nowMs) {
    const next = { ...row, ...(moved.get(row.instanceId) ?? {}) };
    const cancelRecord = canceled.get(row.instanceId);
    if (cancelRecord) next.status = 'CANCELED';
    const startMs = Date.parse(next.startsAt);
    const cancelCutoff = startMs - policy.cancelCutoffMinutes * MINUTE_MS;
    const moveCutoff = startMs - policy.reschedule.cutoffMinutes * MINUTE_MS;
    const confirmed = next.status === 'CONFIRMED';
    const used = changes.get(row.instanceId) ?? 0;
    const offer = (allowed, reason, cutoffMs, changesLeft = null) => ({ allowed, reason, cutoffAt: confirmed ? iso(cutoffMs) : null, changesLeft });
    next.cancel = !confirmed ? offer(false, 'notCancelable', 0) : nowMs >= startMs ? offer(false, 'alreadyStarted', cancelCutoff) : nowMs >= cancelCutoff ? offer(false, 'cutoffPassed', cancelCutoff) : offer(true, null, cancelCutoff);
    const left = Math.max(policy.reschedule.maxChanges - used, 0);
    next.reschedule = !confirmed ? offer(false, 'notReschedulable', 0, null) : nowMs >= startMs ? offer(false, 'alreadyStarted', moveCutoff, left) : nowMs >= moveCutoff ? offer(false, 'cutoffPassed', moveCutoff, left) : left === 0 ? offer(false, 'limitReached', moveCutoff, 0) : offer(true, null, moveCutoff, left);
    next.refund = cancelRecord ? { state: cancelRecord.refundState, amount: cancelRecord.refundState === 'none' ? null : { amount: BOOKED_PRICE * next.quantity, currencyCode: 'VND' } } : null;
    // Store R47 (ADR-100): a CONFIRMED booking whose slot has not ended carries one opaque token (stable per booking; a reschedule issues a new
    // one), valid to the slot's end; any other booking reads `ticket: null`. The mock token holds no booking data beyond a stable suffix.
    next.ticket = confirmed && nowMs < Date.parse(next.endsAt) ? { token: `tk_mock${row.instanceId.replace(/[^A-Za-z0-9]/g, '')}_${used}`, expiresAt: next.endsAt } : null;
    next.canceledBy = cancelRecord?.canceledBy ?? (next.status === 'CANCELED' ? 'store' : null);
    return next;
  }

  return {
    decorate,
    canceled,
    moved,
    changes,
    waitlist,
    /** Test hook: a place opened for an entry (P4 A: the buyer is notified, the first to book wins). */
    open(id) {
      const entry = waitlist.find((e) => e.id === id);
      if (entry) entry.status = 'NOTIFIED';
    },
    /**
     * Test hook (store R46, ADR-099): the first in line is offered the place and it is held until `holdExpiresAt` (the mock does not convert the
     * offer: its cart takes the slot as usual). `expire(id)` lapses it: `EXPIRED`, `holdExpiresAt` kept.
     */
    offer(id, holdExpiresAt) {
      const entry = waitlist.find((e) => e.id === id);
      if (entry) Object.assign(entry, { status: 'OFFERED', holdExpiresAt });
    },
    expire(id) {
      const entry = waitlist.find((e) => e.id === id);
      if (entry) entry.status = 'EXPIRED';
    },
    nextId: (prefix) => `${prefix}_mock_${++sequence}`,
    get preferences() {
      return preferences;
    },
    set preferences(value) {
      preferences = value;
    },
    refundState,
  };
}

export function bookingLifecycleRoutes({ ledger, now, policy = BOOKING_POLICY } = {}) {
  const clock = () => (typeof now === 'function' ? now() : new Date('2026-11-23T05:30:00Z')).getTime();
  const find = (instanceId) => mockBookings(clock()).find((b) => b.instanceId === instanceId) ?? null;
  const current = (instanceId) => {
    const row = find(instanceId);
    return row ? ledger.decorate(row, clock()) : null;
  };
  const entry = (row) => ({ ...row });

  return {
    'POST /booking/me/bookings/:instanceId/cancel': ({ params, headers }) => {
      if (!bearer(headers)) return SIGN_IN();
      const row = current(params.instanceId);
      if (!row) return failure(404, 'NOT_FOUND', 'Booking not found');
      if (ledger.canceled.has(params.instanceId)) return { body: envelope(row) };
      if (!row.cancel.allowed) return failure(409, 'DOMAIN_CONFLICT', 'The booking cannot be canceled', row.cancel.reason);
      ledger.canceled.set(params.instanceId, { canceledBy: 'customer', refundState: ledger.refundState() });
      return { body: envelope(current(params.instanceId)) };
    },
    'POST /booking/me/bookings/:instanceId/reschedule': ({ params, headers, body }) => {
      if (!bearer(headers)) return SIGN_IN();
      const row = current(params.instanceId);
      if (!row) return failure(404, 'NOT_FOUND', 'Booking not found');
      if (!row.reschedule.allowed) return failure(409, 'DOMAIN_CONFLICT', 'The booking cannot be rescheduled', row.reschedule.reason);
      const slot = typeof body?.slotId === 'string' ? courtSlot(body.slotId, clock()) : null;
      if (!slot) return failure(404, 'NOT_FOUND', 'Slot not found', 'slotNotFound');
      if (slot.slotId === row.slotId) return failure(409, 'DOMAIN_CONFLICT', 'The booking is already in this slot', 'sameSlot');
      if (slot.remaining < row.quantity) return failure(409, 'DOMAIN_CONFLICT', 'The slot is full', 'slotFull');
      if (policy.reschedule.samePriceOnly && slot.markdown) return failure(409, 'DOMAIN_CONFLICT', 'The slot has another price', 'priceDiffers');
      ledger.moved.set(params.instanceId, { slotId: slot.slotId, startsAt: iso(slot.startsAt), endsAt: iso(slot.endsAt) });
      ledger.changes.set(params.instanceId, (ledger.changes.get(params.instanceId) ?? 0) + 1);
      return { body: envelope(current(params.instanceId)) };
    },
    'POST /booking/slots/:slotId/waitlist': ({ params, headers, body }) => {
      if (!bearer(headers)) return SIGN_IN();
      const slot = courtSlot(params.slotId, clock());
      if (!slot) return failure(404, 'NOT_FOUND', 'Slot not found', 'slotNotFound');
      if (slot.startsAt <= clock()) return failure(409, 'DOMAIN_CONFLICT', 'The slot has started', 'slotStarted');
      if (slot.remaining > 0) return failure(409, 'DOMAIN_CONFLICT', 'The slot still has room', 'slotNotFull');
      if (!Number.isInteger(body?.quantity) || body.quantity < 1 || body.quantity > 100) return failure(400, 'VALIDATION_ERROR', 'quantity must be 1 to 100', 'invalidQuantity');
      if (ledger.waitlist.some((e) => e.slotId === params.slotId && LIVE.includes(e.status))) return failure(409, 'DOMAIN_CONFLICT', 'Already waiting', 'alreadyWaiting');
      if (ledger.waitlist.filter((e) => LIVE.includes(e.status)).length >= WAITLIST_LIMIT) return failure(409, 'DOMAIN_CONFLICT', 'Too many live waitlist entries', 'waitlistLimit');
      const created = { id: ledger.nextId('wl'), slotId: slot.slotId, resourceId: 'res_mock_court', startsAt: iso(slot.startsAt), endsAt: iso(slot.endsAt), quantity: body.quantity, title: 'Sân cầu lông 1 giờ', storeId: 'st_mock_lunch', status: 'WAITING', position: ledger.waitlist.filter((e) => e.slotId === slot.slotId && e.status === 'WAITING').length + 1, holdExpiresAt: null };
      ledger.waitlist.push(created);
      return { status: 201, body: envelope(entry(created)) };
    },
    'GET /booking/me/waitlist': ({ headers, query }) => {
      if (!bearer(headers)) return SIGN_IN();
      const rows = [...ledger.waitlist].reverse().filter((e) => !query.get('status') || e.status === query.get('status'));
      return { body: envelope(rows.map((row) => ({ ...entry(row), position: row.status === 'WAITING' ? row.position : null })), { total: rows.length, page: 0, limit: 50, cursor: null }) };
    },
    'DELETE /booking/me/waitlist/:id': ({ headers, params }) => {
      if (!bearer(headers)) return SIGN_IN();
      const row = ledger.waitlist.find((e) => e.id === params.id);
      if (!row) return failure(404, 'NOT_FOUND', 'Waitlist entry not found');
      if (LIVE.includes(row.status)) row.status = 'CANCELED';
      return { status: 204, body: null };
    },
    'GET /booking/me/reminder-preferences': ({ headers }) => {
      if (!bearer(headers)) return SIGN_IN();
      return { body: envelope({ ...ledger.preferences, allowedLeadMinutes: [...policy.reminders.allowedLeadMinutes], availableChannels: [...policy.reminders.channels] }) };
    },
    'PUT /booking/me/reminder-preferences': ({ headers, body }) => {
      if (!bearer(headers)) return SIGN_IN();
      const lead = Array.isArray(body?.leadMinutes) ? body.leadMinutes : null;
      if (!lead || lead.length > 1 || lead.some((m) => !policy.reminders.allowedLeadMinutes.includes(m))) return failure(400, 'VALIDATION_ERROR', 'leadMinutes must come from allowedLeadMinutes', 'invalidLeadMinutes');
      const channels = Array.isArray(body?.channels) ? body.channels : null;
      if (!channels || channels.some((c) => !policy.reminders.channels.includes(c))) return failure(400, 'VALIDATION_ERROR', 'channels must come from availableChannels', 'invalidChannel');
      ledger.preferences = { enabled: body.enabled === true, leadMinutes: [...lead], channels: [...channels] };
      return { body: envelope({ ...ledger.preferences, allowedLeadMinutes: [...policy.reminders.allowedLeadMinutes], availableChannels: [...policy.reminders.channels] }) };
    },
  };
}
