import { describe, expect, it } from 'vitest';
import { ErrorKind, createStorefrontApiClient } from '../api/storefront-api.js';
import { createStorefrontMockFetch } from '../mocks/index.js';
import { useSessionStore } from '../stores/session-store.js';
import {
  BookingProblem,
  availabilityWindow,
  bookingProblem,
  bookingReasonProblem,
  bookingProblemText,
  bookingStatusLabel,
  fetchAvailability,
  fetchMyBookingsPage,
  groupSlotsByDay,
  isKnownBookingStatus,
  isUpcomingBooking,
  marketDay,
  maxSlotQuantity,
  toAvailableSlots,
  toLineBooking,
  isHoldLapsed,
  toMyBooking,
  toVariantBooking,
} from './booking.js';

// ADR-017 against the booking mock (the built E17-T04, T10, T12, T13 routes).
const NOW = new Date('2026-11-23T05:30:00Z');
function client({ signedIn = true } = {}) {
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  if (signedIn) useSessionStore.getState().signIn('id-token-1');
  return createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: createStorefrontMockFetch({ now: () => NOW }) });
}
const failureOf = async (promise) => promise.then(() => { throw new Error('expected a failure'); }, (error) => error);

describe('adapters', () => {
  it('keeps usable slots soonest first, drops the rest, and reads the informational price', () => {
    const slots = toAvailableSlots([
      { slotId: 's2', startsAt: '2026-11-24T10:00:00Z', endsAt: '2026-11-24T11:00:00Z', remaining: 0, minParticipants: 1, price: null },
      { slotId: 's1', startsAt: '2026-11-24T09:00:00Z', endsAt: '2026-11-24T10:00:00Z', remaining: 3, minParticipants: 2, price: { amount: '120000', currencyCode: 'VND', source: 'MARKDOWN', discountBp: 2000, nextChangeAt: null } },
      { slotId: '', startsAt: '2026-11-24T09:00:00Z', endsAt: '2026-11-24T10:00:00Z', remaining: 1 },
      { slotId: 'bad', startsAt: '2026-11-24T11:00:00Z', endsAt: '2026-11-24T10:00:00Z', remaining: 1 },
      { slotId: 'nodate', remaining: 1 },
    ]);
    expect(slots.map((s) => s.slotId)).toEqual(['s1', 's2']);
    expect(slots[0]).toMatchObject({ remaining: 3, minParticipants: 2, price: { amount: 120000, currencyCode: 'VND', markdown: true, discountBp: 2000 } });
    expect(slots[1]).toMatchObject({ remaining: 0, minParticipants: null, price: null });
    expect(toAvailableSlots(null)).toEqual([]);
  });

  it('reads a booking row, with title and storeId when the backend sends them', () => {
    const row = { instanceId: 'bk1', orderId: 'o1', slotId: 's1', resourceId: 'r1', startsAt: '2026-11-24T09:00:00+07:00', endsAt: '2026-11-24T10:00:00+07:00', quantity: 2, status: 'CONFIRMED', title: ' Sân 1 ', storeId: 'st1' };
    expect(toMyBooking(row)).toMatchObject({ instanceId: 'bk1', orderId: 'o1', quantity: 2, title: 'Sân 1', storeId: 'st1' });
    expect(toMyBooking({ ...row, title: null, storeId: undefined, quantity: 0 })).toMatchObject({ title: null, storeId: null, quantity: 1 });
    expect(toMyBooking({ ...row, status: '' })).toBeNull();
    expect(toMyBooking({ ...row, startsAt: 'tomorrow' })).toBeNull();
  });

  it('reads the built variant facts and the built cart-line facts, and ignores an ordinary line (`booking: null`)', () => {
    expect(toVariantBooking({ resourceId: 'r1', kind: 'FACILITY', durationMinutes: 60 })).toEqual({ resourceId: 'r1', kind: 'FACILITY', durationMinutes: 60 });
    expect(toVariantBooking(null)).toBeNull();
    expect(toLineBooking({ slotId: 's1', resourceId: 'r1', startsAt: '2026-11-24T09:00:00Z', endsAt: '2026-11-24T10:00:00Z', holdExpiresAt: '2026-11-23T05:45:00Z' })).toMatchObject({ slotId: 's1', holdExpiresAt: '2026-11-23T05:45:00Z' });
    expect(toLineBooking({ slotId: 's1', startsAt: '2026-11-24T09:00:00Z', endsAt: '2026-11-24T10:00:00Z' }).holdExpiresAt).toBeNull();
    expect(toLineBooking(undefined)).toBeNull();
    expect(toLineBooking(null)).toBeNull();
  });

  it('judges a hold lapsed from its stored expiry and the clock, never from a status', () => {
    const held = toLineBooking({ slotId: 's1', startsAt: '2026-11-24T09:00:00Z', endsAt: '2026-11-24T10:00:00Z', holdExpiresAt: '2026-11-23T05:45:00Z' });
    expect(isHoldLapsed(held, new Date('2026-11-23T05:44:59Z'))).toBe(false);
    expect(isHoldLapsed(held, new Date('2026-11-23T05:45:00Z'))).toBe(true);
    expect(isHoldLapsed({ ...held, holdExpiresAt: null }, new Date('2030-01-01T00:00:00Z'))).toBe(false);
    expect(isHoldLapsed(null)).toBe(false);
  });
});

describe('helpers', () => {
  it('groups slots by the market day, not the UTC day', () => {
    // 18:00 UTC on the 23rd is 01:00 on the 24th in Ho Chi Minh City.
    expect(marketDay('2026-11-23T18:00:00Z')).toBe('2026-11-24');
    const slots = toAvailableSlots([
      { slotId: 'a', startsAt: '2026-11-23T18:00:00Z', endsAt: '2026-11-23T19:00:00Z', remaining: 1 },
      { slotId: 'b', startsAt: '2026-11-23T03:00:00Z', endsAt: '2026-11-23T04:00:00Z', remaining: 1 },
      { slotId: 'c', startsAt: '2026-11-23T17:00:00Z', endsAt: '2026-11-23T18:00:00Z', remaining: 1 },
    ]);
    expect(groupSlotsByDay(slots).map((g) => [g.day, g.slots.map((s) => s.slotId)])).toEqual([['2026-11-23', ['b']], ['2026-11-24', ['c', 'a']]]);
  });

  it('caps the quantity at the places left, and the window at 31 days', () => {
    expect(maxSlotQuantity({ remaining: 3 })).toBe(3);
    expect(maxSlotQuantity({ remaining: 0 })).toBe(0);
    expect(maxSlotQuantity(null)).toBe(0);
    const { from, to } = availabilityWindow(NOW, 90);
    expect(Date.parse(to) - Date.parse(from)).toBe(31 * 24 * 60 * 60 * 1000);
    expect(availabilityWindow(NOW).from).toBe('2026-11-23T05:30:00.000Z');
  });

  it('tells upcoming bookings from the rest', () => {
    const booking = (status, endsAt) => ({ status, endsAt });
    expect(isUpcomingBooking(booking('CONFIRMED', '2026-11-24T10:00:00Z'), NOW)).toBe(true);
    expect(isUpcomingBooking(booking('CONFIRMED', '2026-11-22T10:00:00Z'), NOW)).toBe(false);
    expect(isUpcomingBooking(booking('CANCELED', '2026-11-24T10:00:00Z'), NOW)).toBe(false);
    expect(isUpcomingBooking(booking('CHECKED_IN', '2026-11-24T10:00:00Z'), NOW)).toBe(true);
  });

  it('labels the known statuses and shows an unknown one as it came', () => {
    expect(bookingStatusLabel('NO_SHOW')).toBe('Vắng mặt');
    expect(isKnownBookingStatus('PAID')).toBe(false);
    expect(bookingStatusLabel('PAID')).toBe('PAID');
  });
});

describe('bookingProblem', () => {
  const error = (kind, reason) => ({ kind, errors: reason ? [{ code: 'X', message: 'm', reason }] : [] });
  it('reads the reason first, then the status; messages are never matched', () => {
    expect(bookingProblem(error(ErrorKind.CONFLICT, 'holdLapsed'))).toBe(BookingProblem.HOLD_LAPSED);
    expect(bookingProblem(error(ErrorKind.CONFLICT, 'slotFull'))).toBe(BookingProblem.SLOT_FULL);
    expect(bookingProblem(error(ErrorKind.CONFLICT))).toBe(BookingProblem.SLOT_FULL);
    expect(bookingProblem(error(ErrorKind.VALIDATION, 'unknownRegion'))).toBe(BookingProblem.REGION_NOT_SERVED);
    expect(bookingProblem(error(ErrorKind.UNPROCESSABLE, 'regionNotServed'))).toBe(BookingProblem.REGION_NOT_SERVED);
    expect(bookingProblem(error(ErrorKind.UNPROCESSABLE, 'bookingPrepaidOnly'))).toBe(BookingProblem.PREPAID_ONLY);
    expect(bookingProblem(error(ErrorKind.VALIDATION, 'slotRequired'))).toBe(BookingProblem.PROGRAMMING);
    expect(bookingProblem(error(ErrorKind.FORBIDDEN, 'bookingLineNotMergeable'))).toBe(BookingProblem.SIGN_IN);
    expect(bookingProblem(error(ErrorKind.NETWORK))).toBe(BookingProblem.OFFLINE);
    expect(bookingProblem(error(ErrorKind.NOT_FOUND))).toBe(BookingProblem.NOT_FOUND);
    expect(bookingProblem({ kind: 'server', errors: [{ message: 'Giờ này đã hết chỗ' }] })).toBe(BookingProblem.FAILED);
    expect(bookingProblemText(BookingProblem.REGION_NOT_SERVED)).toBe('Dịch vụ này chưa phục vụ khu vực của bạn.');
  });
});

describe('the built booking routes (mock)', () => {
  it('lists the open slots with the cluster channel, and prices them only when a region is sent', async () => {
    const api = client({ signedIn: false });
    const plain = await fetchAvailability(api, { resourceId: 'res_mock_court', channelId: 'sc_mock_ehome3' });
    expect(plain.length).toBeGreaterThan(10);
    expect(plain.every((s) => s.price === null)).toBe(true);
    expect(plain.find((s) => s.remaining === 0)).toBeTruthy();
    const priced = await fetchAvailability(api, { resourceId: 'res_mock_court', channelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' });
    expect(priced[0].price).toMatchObject({ amount: 150000, currencyCode: 'VND', markdown: false });
    expect(priced.find((s) => s.price.markdown)).toBeTruthy();
    expect(priced.find((s) => s.minParticipants === 2)).toBeTruthy();
  });

  it('narrows to the window and refuses what the backend refuses, with the reason', async () => {
    const api = client({ signedIn: false });
    const day = await fetchAvailability(api, { resourceId: 'res_mock_court', channelId: 'c', ...availabilityWindow(NOW, 1) });
    expect(day.length).toBeLessThanOrEqual(24);
    expect(await fetchAvailability(api, { resourceId: 'res_mock_empty', channelId: 'c' })).toEqual([]);
    const noChannel = await failureOf(fetchAvailability(api, { resourceId: 'res_mock_court', channelId: '' }));
    expect(bookingProblem(noChannel)).toBe(BookingProblem.PROGRAMMING);
    const unknown = await failureOf(fetchAvailability(api, { resourceId: 'res_mock_court', channelId: 'c', regionId: 'reg_nowhere' }));
    expect([unknown.kind, unknown.errors[0].reason]).toEqual([ErrorKind.VALIDATION, 'unknownRegion']);
    const unserved = await failureOf(fetchAvailability(api, { resourceId: 'res_mock_court', channelId: 'c', regionId: 'reg_mock_far' }));
    expect([unserved.kind, bookingProblem(unserved)]).toEqual([ErrorKind.UNPROCESSABLE, BookingProblem.REGION_NOT_SERVED]);
    const window = availabilityWindow(NOW, 31);
    const tooLong = await failureOf(fetchAvailability(api, { resourceId: 'res_mock_court', channelId: 'c', from: window.from, to: new Date(Date.parse(window.to) + 1000).toISOString() }));
    expect(tooLong.errors[0].reason).toBe('invalidWindow');
    expect((await failureOf(fetchAvailability(api, { resourceId: 'res_nope', channelId: 'c' }))).kind).toBe(ErrorKind.NOT_FOUND);
  });

  it('lists my bookings newest first with title and storeId, pages, filters, and refuses a bad status', async () => {
    const api = client();
    const first = await fetchMyBookingsPage(api, { page: 0, limit: 20 });
    expect(first.bookings).toHaveLength(20);
    expect(first.hasMore).toBe(true);
    expect(first.bookings[0]).toMatchObject({ storeId: 'st_mock_lunch', title: 'Sân cầu lông 1 giờ' });
    const starts = first.bookings.map((b) => Date.parse(b.startsAt));
    expect([...starts].sort((a, b) => b - a)).toEqual(starts);
    const second = await fetchMyBookingsPage(api, { page: 1, limit: 20 });
    expect(second.hasMore).toBe(false);
    expect(second.bookings).toHaveLength(6);
    const confirmed = await fetchMyBookingsPage(api, { status: 'CONFIRMED', limit: 50 });
    expect(confirmed.bookings.every((b) => b.status === 'CONFIRMED')).toBe(true);
    expect((await failureOf(fetchMyBookingsPage(api, { status: 'PAID' }))).errors[0].reason).toBe('invalidStatus');
    expect((await failureOf(fetchMyBookingsPage(api, { limit: 51 }))).errors[0].reason).toBe('invalidPaging');
  });

  it('needs a person for my bookings', async () => {
    const error = await failureOf(fetchMyBookingsPage(client({ signedIn: false })));
    expect([ErrorKind.UNAUTHORIZED, ErrorKind.FORBIDDEN]).toContain(error.kind);
  });
});

describe('bookingReasonProblem (E05-T03)', () => {
  const error = (status, kind, reason) => ({ kind, status, errors: [{ code: 'X', message: 'x', ...(reason ? { reason } : {}) }] });
  it('names a problem only from a booking reason, never from the status', () => {
    expect(bookingReasonProblem(error(409, ErrorKind.CONFLICT, 'slotFull'))).toBe(BookingProblem.SLOT_FULL);
    expect(bookingReasonProblem(error(409, ErrorKind.CONFLICT, 'holdLapsed'))).toBe(BookingProblem.HOLD_LAPSED);
    expect(bookingReasonProblem(error(409, ErrorKind.CONFLICT, 'stallNotOperating'))).toBeNull();
    expect(bookingReasonProblem(error(409, ErrorKind.CONFLICT))).toBeNull();
    expect(bookingProblem(error(409, ErrorKind.CONFLICT))).toBe(BookingProblem.SLOT_FULL);
  });
});

// R35 (built, backend E17-T14; ADR-019): the booking-owned lookup from variants to resources, against its mock.
import { fetchVariantResources, toResourceKind, toVariantResources, variantResourcesKey } from './booking.js';

describe('variant → resource lookup (R35, built)', () => {
  it('reads one entry per bookable variant and drops malformed ones; the first entry of a variant wins', () => {
    const map = toVariantResources([
      { variantId: 'v1', resourceId: 'r1', kind: 'FACILITY', durationMinutes: 60 },
      { variantId: 'v1', resourceId: 'r2', kind: 'SESSION', durationMinutes: 30 },
      { variantId: 'v2', resourceId: '', kind: 'FACILITY', durationMinutes: 60 },
      { resourceId: 'r3' },
      { variantId: 'v4', resourceId: 'r4', kind: 'court', durationMinutes: -5 },
      null,
    ]);
    expect([...map.keys()]).toEqual(['v1', 'v4']);
    expect(map.get('v1')).toEqual({ resourceId: 'r1', kind: 'FACILITY', durationMinutes: 60 });
    expect(map.get('v4')).toEqual({ resourceId: 'r4', kind: 'other', durationMinutes: null });
    expect(toVariantResources(undefined).size).toBe(0);
  });

  it('asks once for the variants of a menu: IDs deduplicated and joined, the channel sent, a variant absent from the answer is ordinary', async () => {
    const apiClient = client({ signedIn: false });
    const map = await fetchVariantResources(apiClient, { variantIds: ['var_01_1', 'var_mock_court_hour', 'var_01_1', ' '], channelId: 'sc_mock_ehome3' });
    expect([...map.keys()]).toEqual(['var_mock_court_hour']);
    expect(map.get('var_mock_court_hour')).toEqual({ resourceId: 'res_mock_court', kind: 'FACILITY', durationMinutes: 60 });
  });

  it('maps the stored kinds and any other value to other', () => {
    expect(['FACILITY', 'PRACTITIONER', 'SESSION', 'court', null].map(toResourceKind)).toEqual(['FACILITY', 'PRACTITIONER', 'SESSION', 'other', 'other']);
  });

  it('makes no call without a variant and splits a long menu into batches of at most 50 IDs, merged', async () => {
    const calls = [];
    const apiClient = { get: async (path, options) => { calls.push({ path, options }); return { data: [] }; } };
    expect((await fetchVariantResources(apiClient, { variantIds: [] })).size).toBe(0);
    expect(calls).toHaveLength(0);
    const merged = await fetchVariantResources(apiClient, { variantIds: Array.from({ length: 120 }, (_, i) => `v${i}`), channelId: 'sc' });
    expect(merged.size).toBe(0);
    expect(calls.map((c) => c.options.query.variantIds.split(',').length)).toEqual([50, 50, 20]);
    expect(calls[0].path).toBe('/booking/variants/resources');
    expect(calls.every((c) => c.options.query.channelId === 'sc')).toBe(true);
    await fetchVariantResources(apiClient, { variantIds: ['a'] });
    expect(calls.at(-1).options.query.channelId).toBeUndefined();
  });

  it('keys the lookup by the sorted IDs and the channel', () => {
    expect(variantResourcesKey(['b', 'a'], 'sc')).toEqual(variantResourcesKey(['a', 'b'], 'sc'));
    expect(variantResourcesKey(['a'], 'sc')).not.toEqual(variantResourcesKey(['a'], 'other'));
  });

  it('the mock answers an unreachable channel with an empty list and refuses 51 IDs with invalidVariantIds', async () => {
    const apiClient = client({ signedIn: false });
    expect((await fetchVariantResources(apiClient, { variantIds: ['var_mock_court_hour'], channelId: 'sc_nowhere' })).size).toBe(0);
    const error = await failureOf(apiClient.get('/booking/variants/resources', { query: { variantIds: Array.from({ length: 51 }, (_, i) => `v${i}`).join(',') } }));
    expect(error.errors[0]).toMatchObject({ reason: 'invalidVariantIds' });
  });

  it('the mock refuses a blank list with the reason invalidVariantIds', async () => {
    const error = await failureOf(client({ signedIn: false }).get('/booking/variants/resources', { query: { variantIds: ' ' } }));
    expect(error.errors[0]).toMatchObject({ code: 'VALIDATION_ERROR', reason: 'invalidVariantIds' });
  });
});
