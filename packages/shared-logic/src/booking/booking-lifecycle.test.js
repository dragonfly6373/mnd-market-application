// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { ErrorKind, createStorefrontApiClient } from '../api/storefront-api.js';
import { StorefrontProvider } from '../api/storefront-api.js';
import { createQueryClient } from '../query/query-client.js';
import { BOOKING_POLICY, RefundMode } from './booking-policy.js';
import { WAITLIST_LIMIT, bookingLifecycleRoutes, createBookingLedger, createStorefrontMockFetch } from '../mocks/index.js';
import { useCartStore } from '../stores/cart-store.js';
import { useSessionStore } from '../stores/session-store.js';
import { toMyBooking } from './booking.js';
import {
  cancelBooking,
  fetchReminderPreferences,
  fetchWaitlist,
  isSlotRefusal,
  joinWaitlist,
  leaveWaitlist,
  lifecycleProblemText,
  lifecycleReason,
  rescheduleBooking,
  saveReminderPreferences,
  toReminderPreferences,
  toWaitlistEntry,
  useCancelBooking,
  useReminderPreferences,
  useWaitlist,
  useWaitlistOffer,
  isOfferLapsed,
  isOfferLive,
  waitlistStatusLabel,
} from './booking-lifecycle.js';
import { cancelPolicyText, leadTimeText, offerReasonText, refundStateText } from './booking-policy.js';
import { fetchMyBookingsPage, isTicketLive, toBookingTicket } from './booking.js';

// The built R36 (backend ADR-082, ADR-023) against its mock: the policy values come from booking-policy.js.
const NOW = new Date('2026-11-23T05:30:00Z');
function client({ signedIn = true, bookingPolicy, now = NOW } = {}) {
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  if (signedIn) useSessionStore.getState().signIn('id-token-1');
  return createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: createStorefrontMockFetch({ now: () => now, bookingPolicy }) });
}
const failureOf = async (promise) => promise.then(() => { throw new Error('expected a failure'); }, (error) => error);
const firstConfirmed = async (api) => (await fetchMyBookingsPage(api, { status: 'CONFIRMED', limit: 50 })).bookings[0];

describe('adapters', () => {
  it('reads the R36 row fields, and an older backend without them gives null', () => {
    const base = { instanceId: 'b', startsAt: '2026-12-10T10:00:00+07:00', endsAt: '2026-12-10T11:00:00+07:00', status: 'CANCELED' };
    const row = toMyBooking({ ...base, cancel: { allowed: false, reason: 'notCancelable', cutoffAt: null }, reschedule: { allowed: true, reason: null, cutoffAt: '2026-12-10T08:00:00+07:00', changesLeft: 1 }, refund: { state: 'pending', amount: { amount: '150000', currencyCode: 'VND' } }, canceledBy: 'customer' });
    expect(row.cancel).toEqual({ allowed: false, reason: 'notCancelable', cutoffAt: null, changesLeft: null });
    expect(row.reschedule).toMatchObject({ allowed: true, changesLeft: 1, cutoffAt: '2026-12-10T08:00:00+07:00' });
    expect(row.refund).toEqual({ state: 'pending', amount: 150000 });
    expect(row.canceledBy).toBe('customer');
    expect(toMyBooking(base)).toMatchObject({ cancel: null, reschedule: null, refund: null, canceledBy: null });
  });

  it('reads waitlist entries and preferences defensively', () => {
    expect(toWaitlistEntry({ id: 'w', slotId: 's', startsAt: '2026-12-10T10:00:00Z', endsAt: '2026-12-10T11:00:00Z', quantity: 0, status: 'WAITING', position: 2 })).toMatchObject({ id: 'w', quantity: 1, position: 2, holdExpiresAt: null });
    expect(toWaitlistEntry({ id: '', slotId: 's' })).toBeNull();
    expect(toReminderPreferences({ enabled: true, leadMinutes: [120, 30, 30, 'x'], allowedLeadMinutes: [30, 120], channels: ['WEB_PUSH'], availableChannels: ['WEB_PUSH', ''] })).toEqual({ enabled: true, leadMinutes: [30, 120], allowedLeadMinutes: [30, 120], channels: ['WEB_PUSH'], availableChannels: ['WEB_PUSH'] });
    expect(toReminderPreferences(null)).toMatchObject({ enabled: false, leadMinutes: [] });
    expect(waitlistStatusLabel('NOTIFIED')).toBe('Có chỗ rồi');
    expect(waitlistStatusLabel('NEW')).toBe('NEW');
  });
});

describe('cancel (P1, P2)', () => {
  it('offers cancel on an upcoming confirmed booking with the cutoff and cancels it, once, with the refund state', async () => {
    const api = client();
    const booking = await firstConfirmed(api);
    expect(booking.cancel).toMatchObject({ allowed: true, reason: null });
    expect(Date.parse(booking.startsAt) - Date.parse(booking.cancel.cutoffAt)).toBe(BOOKING_POLICY.cancelCutoffMinutes * 60 * 1000);
    const canceled = await cancelBooking(api, { instanceId: booking.instanceId });
    expect(canceled).toMatchObject({ status: 'CANCELED', canceledBy: 'customer', refund: { state: 'pending', amount: expect.any(Number) } });
    expect(canceled.cancel.allowed).toBe(false);
    expect(await cancelBooking(api, { instanceId: booking.instanceId })).toMatchObject({ status: 'CANCELED' });
    const read = (await fetchMyBookingsPage(api, { status: 'CANCELED', limit: 50 })).bookings.find((b) => b.instanceId === booking.instanceId);
    expect(read).toMatchObject({ canceledBy: 'customer', refund: { state: 'pending' } });
  });

  it('follows the policy module: a long cutoff refuses with cutoffPassed, and the refund mode changes the state', async () => {
    const soon = client({ bookingPolicy: { ...BOOKING_POLICY, cancelCutoffMinutes: 3 * 24 * 60 } });
    const booking = (await fetchMyBookingsPage(soon, { status: 'CONFIRMED', limit: 50 })).bookings.find((b) => !b.cancel.allowed);
    expect(booking.cancel).toMatchObject({ allowed: false, reason: 'cutoffPassed' });
    const error = await failureOf(cancelBooking(soon, { instanceId: booking.instanceId }));
    expect(error.kind).toBe(ErrorKind.CONFLICT);
    expect(lifecycleReason(error)).toBe('cutoffPassed');
    expect(lifecycleProblemText(error)).toBe('Đã quá hạn, không thể thực hiện nữa.');

    const auto = client({ bookingPolicy: { ...BOOKING_POLICY, refundMode: RefundMode.AUTOMATIC } });
    expect((await cancelBooking(auto, { instanceId: (await firstConfirmed(auto)).instanceId })).refund.state).toBe('refunded');
  });

  it('refuses a booking that is not the buyer\'s, a completed one, and a signed-out call', async () => {
    const api = client();
    expect((await failureOf(cancelBooking(api, { instanceId: 'bk_nobody' }))).kind).toBe(ErrorKind.NOT_FOUND);
    const done = (await fetchMyBookingsPage(api, { status: 'COMPLETED', limit: 50 })).bookings[0];
    expect(done.cancel).toMatchObject({ allowed: false, reason: 'notCancelable' });
    expect(lifecycleReason(await failureOf(cancelBooking(api, { instanceId: done.instanceId })))).toBe('notCancelable');
    const out = client({ signedIn: false });
    expect([ErrorKind.UNAUTHORIZED, ErrorKind.FORBIDDEN]).toContain((await failureOf(cancelBooking(out, { instanceId: done.instanceId }))).kind);
  });
});

describe('reschedule (P3)', () => {
  it('moves to another slot of the same price once, then reports the limit', async () => {
    const api = client();
    const booking = await firstConfirmed(api);
    expect(booking.reschedule).toMatchObject({ allowed: true, changesLeft: BOOKING_POLICY.reschedule.maxChanges });
    const moved = await rescheduleBooking(api, { instanceId: booking.instanceId, slotId: 'slot_mock_5' });
    expect(moved).toMatchObject({ instanceId: booking.instanceId, slotId: 'slot_mock_5', status: 'CONFIRMED' });
    expect(moved.startsAt).not.toBe(booking.startsAt);
    expect(moved.reschedule).toMatchObject({ allowed: false, reason: 'limitReached', changesLeft: 0 });
    expect(lifecycleReason(await failureOf(rescheduleBooking(api, { instanceId: booking.instanceId, slotId: 'slot_mock_6' })))).toBe('limitReached');
  });

  it('words a full slot, another price, and an unknown slot, and reads the availability again after a slot refusal', async () => {
    const api = client();
    const booking = await firstConfirmed(api);
    const full = await failureOf(rescheduleBooking(api, { instanceId: booking.instanceId, slotId: 'slot_mock_1' }));
    expect(lifecycleReason(full)).toBe('slotFull');
    expect(isSlotRefusal(full)).toBe(true);
    expect(lifecycleProblemText(full)).toBe('Giờ này đã hết chỗ, vui lòng chọn giờ khác.');
    expect(lifecycleReason(await failureOf(rescheduleBooking(api, { instanceId: booking.instanceId, slotId: 'slot_mock_3' })))).toBe('priceDiffers');
    expect(lifecycleReason(await failureOf(rescheduleBooking(api, { instanceId: booking.instanceId, slotId: 'nope' })))).toBe('slotNotFound');
  });
});

describe('waitlist (P4)', () => {
  it('joins a full slot, lists it, refuses a repeat and a slot with room, and leaves idempotently', async () => {
    const api = client();
    const entry = await joinWaitlist(api, { slotId: 'slot_mock_1', quantity: 1 });
    expect(entry).toMatchObject({ slotId: 'slot_mock_1', status: 'WAITING', position: 1, quantity: 1 });
    expect(lifecycleReason(await failureOf(joinWaitlist(api, { slotId: 'slot_mock_1', quantity: 1 })))).toBe('alreadyWaiting');
    expect(lifecycleReason(await failureOf(joinWaitlist(api, { slotId: 'slot_mock_0', quantity: 1 })))).toBe('slotNotFull');
    expect(lifecycleProblemText(await failureOf(joinWaitlist(api, { slotId: 'slot_mock_0', quantity: 1 })))).toBe('Giờ này còn chỗ, bạn có thể đặt ngay.');
    expect((await fetchWaitlist(api)).map((e) => e.id)).toEqual([entry.id]);
    await leaveWaitlist(api, { id: entry.id });
    await leaveWaitlist(api, { id: entry.id });
    expect((await fetchWaitlist(api))[0].status).toBe('CANCELED');
  });
});

describe('the built refusals of backend ADR-082 D10', () => {
  it('has a Vietnamese line for every reason the backend defines', () => {
    const reasons = ['cutoffPassed', 'notCancelable', 'alreadyStarted', 'limitReached', 'notReschedulable', 'differentResource', 'priceDiffers', 'slotFull', 'slotClosed', 'sameSlot', 'slotNotFound', 'slotNotFull', 'alreadyWaiting', 'slotStarted', 'waitlistLimit', 'invalidQuantity', 'invalidLeadMinutes', 'invalidChannel', 'invalidReasonCode'];
    const generic = lifecycleProblemText({ kind: ErrorKind.UNKNOWN, errors: [] });
    for (const reason of reasons) {
      const line = lifecycleProblemText({ kind: ErrorKind.CONFLICT, errors: [{ code: 'DOMAIN_CONFLICT', message: 'x', reason }] });
      expect(line, reason).not.toBe(generic);
      expect(line, reason).toMatch(/[ăâđêôơưáàạảãéèẹẻẽíìịỉĩóòọỏõúùụủũýỳỵỷỹ]|[A-Z]/);
    }
  });

  it('refuses a cancel after the start with alreadyStarted, and a move to the same slot with sameSlot', async () => {
    // The mock's rows move with its clock, so a started slot is decorated directly.
    const started = createBookingLedger().decorate({ instanceId: 'bk_started', status: 'CONFIRMED', quantity: 1, slotId: 's', startsAt: '2026-11-23T05:00:00Z', endsAt: '2026-11-23T06:00:00Z' }, NOW.getTime());
    expect(started.cancel).toMatchObject({ allowed: false, reason: 'alreadyStarted' });
    expect(started.reschedule).toMatchObject({ allowed: false, reason: 'alreadyStarted' });
    expect(lifecycleProblemText({ kind: ErrorKind.CONFLICT, errors: [{ reason: 'alreadyStarted' }] })).toBe('Lịch này đã bắt đầu, không thể thay đổi nữa.');
    const api = client({ bookingPolicy: { ...BOOKING_POLICY, reschedule: { ...BOOKING_POLICY.reschedule, maxChanges: 2 } } });
    const own = await firstConfirmed(api);
    await rescheduleBooking(api, { instanceId: own.instanceId, slotId: 'slot_mock_5' });
    expect(lifecycleReason(await failureOf(rescheduleBooking(api, { instanceId: own.instanceId, slotId: 'slot_mock_5' })))).toBe('sameSlot');
  });

  it('refuses a quantity outside 1..100 and the 21st live waitlist entry', async () => {
    const api = client();
    expect(lifecycleReason(await failureOf(joinWaitlist(api, { slotId: 'slot_mock_1', quantity: 0 })))).toBe('invalidQuantity');
    expect(lifecycleReason(await failureOf(joinWaitlist(api, { slotId: 'slot_mock_1', quantity: 101 })))).toBe('invalidQuantity');
    const ledger = createBookingLedger();
    for (let i = 0; i < WAITLIST_LIMIT; i += 1) ledger.waitlist.push({ id: 'wl_' + i, slotId: 'other_' + i, status: 'WAITING' });
    const routes = bookingLifecycleRoutes({ ledger, now: () => NOW });
    const refused = routes['POST /booking/slots/:slotId/waitlist']({ params: { slotId: 'slot_mock_1' }, headers: new Headers({ Authorization: 'Bearer t' }), body: { quantity: 1 } });
    expect(refused).toMatchObject({ status: 409, body: { errors: [{ reason: 'waitlistLimit' }] } });
  });

  it('treats leaving an unknown or foreign entry (404) as already left', async () => {
    await expect(leaveWaitlist(client(), { id: 'wl_unknown' })).resolves.toBeUndefined();
  });
});

describe('reminder preferences (P5)', () => {
  it('starts opted out with the policy lead times, saves a valid choice and refuses an invalid one', async () => {
    const api = client();
    const first = await fetchReminderPreferences(api);
    expect(first).toMatchObject({ enabled: false, leadMinutes: [120], allowedLeadMinutes: [30, 120, 1440], availableChannels: ['WEB_PUSH'] });
    expect(await saveReminderPreferences(api, { enabled: true, leadMinutes: [1440], channels: ['WEB_PUSH'] })).toMatchObject({ enabled: true, leadMinutes: [1440] });
    expect((await fetchReminderPreferences(api)).enabled).toBe(true);
    expect(lifecycleReason(await failureOf(saveReminderPreferences(api, { enabled: true, leadMinutes: [7], channels: ['WEB_PUSH'] })))).toBe('invalidLeadMinutes');
    expect(lifecycleReason(await failureOf(saveReminderPreferences(api, { enabled: true, leadMinutes: [30], channels: ['ZNS'] })))).toBe('invalidChannel');
    // The backend stores one lead per person (backend ADR-082 D7): two values are refused.
    expect(lifecycleReason(await failureOf(saveReminderPreferences(api, { enabled: true, leadMinutes: [30, 120], channels: ['WEB_PUSH'] })))).toBe('invalidLeadMinutes');
  });
});

describe('words', () => {
  it('words the policy from the module, with the backend cutoff when sent', () => {
    expect(leadTimeText(120)).toBe('2 giờ');
    expect(leadTimeText(30)).toBe('30 phút');
    expect(leadTimeText(1440)).toBe('1 ngày');
    expect(cancelPolicyText({ cutoffText: '08:00 10/12' })).toContain('Bạn có thể hủy đến 08:00 10/12.');
    expect(cancelPolicyText()).toContain('đến 2 giờ trước giờ bắt đầu');
    expect(cancelPolicyText({}, { ...BOOKING_POLICY, refundMode: RefundMode.NONE })).toContain('không được hoàn tiền');
    expect(refundStateText({ state: 'pending' })).toBe('Chờ gian hàng hoàn tiền');
    expect(refundStateText(null)).toBeNull();
    expect(offerReasonText('cutoffPassed', { cutoffText: '08:00' })).toBe('Đã quá hạn hủy lúc 08:00.');
    expect(offerReasonText('limitReached')).toBe('Đã hết lượt đổi giờ.');
    expect(lifecycleProblemText({ kind: ErrorKind.NETWORK })).toContain('ngoại tuyến');
    expect(lifecycleProblemText(null)).toBe('Chưa thực hiện được. Vui lòng thử lại.');
  });
});

describe('hooks', () => {
  function wrapperFor(api) {
    const queryClient = createQueryClient();
    return ({ children }) => createElement(StorefrontProvider, { apiClient: api, queryClient }, children);
  }

  it('cancels through the hook, refreshing the buyer\'s bookings', async () => {
    const api = client();
    const { result } = renderHook(() => useCancelBooking(), { wrapper: wrapperFor(api) });
    const booking = await firstConfirmed(api);
    let saved;
    await act(async () => { saved = await result.current.mutateAsync({ instanceId: booking.instanceId }); });
    expect(saved).toMatchObject({ status: 'CANCELED' });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it('lists only open waitlist entries and reads the usable channels of this app', async () => {
    const api = client();
    await joinWaitlist(api, { slotId: 'slot_mock_1', quantity: 1 });
    const { result } = renderHook(() => ({ list: useWaitlist(), prefs: useReminderPreferences({ supportedChannels: ['WEB_PUSH'] }), none: useReminderPreferences({ supportedChannels: [] }) }), { wrapper: wrapperFor(api) });
    await waitFor(() => expect(result.current.list.entries).toHaveLength(1));
    await waitFor(() => expect(result.current.prefs.usableChannels).toEqual(['WEB_PUSH']));
    expect(result.current.none.usableChannels).toEqual([]);
  });
});

// E13-T08 (ADR-035 D8; store R47, ADR-100): the QR ticket of a confirmed booking.
describe('booking ticket (store R47)', () => {
  it('reads the opaque token and its end, and null for anything else', () => {
    expect(toBookingTicket({ token: 'tk_7Yq-_Ab', expiresAt: '2026-12-06T03:00:00Z' })).toEqual({ token: 'tk_7Yq-_Ab', expiresAt: '2026-12-06T03:00:00Z' });
    expect(toBookingTicket(null)).toBeNull();
    expect(toBookingTicket({ token: 'has space', expiresAt: '2026-12-06T03:00:00Z' })).toBeNull();
    expect(toBookingTicket({ token: 'tk_ok', expiresAt: 'soon' })).toBeNull();
    expect(toBookingTicket({ token: 'x'.repeat(129), expiresAt: '2026-12-06T03:00:00Z' })).toBeNull();
    const base = { instanceId: 'b', startsAt: '2026-12-10T10:00:00+07:00', endsAt: '2026-12-10T11:00:00+07:00', status: 'CONFIRMED' };
    expect(toMyBooking(base).ticket).toBeNull();
    expect(toMyBooking({ ...base, ticket: { token: 'tk_a', expiresAt: '2026-12-10T11:00:00+07:00', extra: 1 } }).ticket).toEqual({ token: 'tk_a', expiresAt: '2026-12-10T11:00:00+07:00' });
  });

  it('is live until the slot ends', () => {
    const ticket = { token: 'tk_a', expiresAt: '2026-12-06T03:00:00Z' };
    expect(isTicketLive(ticket, Date.parse('2026-12-06T02:59:59Z'))).toBe(true);
    expect(isTicketLive(ticket, Date.parse('2026-12-06T03:00:00Z'))).toBe(false);
    expect(isTicketLive(null)).toBe(false);
  });

  it('the mock gives a confirmed booking a ticket to the slot end, a reschedule a new one, and a cancel none', async () => {
    const api = client();
    const booking = await firstConfirmed(api);
    expect(booking.ticket).toEqual({ token: expect.stringMatching(/^tk_[A-Za-z0-9_-]+$/), expiresAt: booking.endsAt });
    const moved = await rescheduleBooking(api, { instanceId: booking.instanceId, slotId: 'slot_mock_5' });
    expect(moved.ticket.token).not.toBe(booking.ticket.token);
    expect(moved.ticket.expiresAt).toBe(moved.endsAt);
    const other = (await fetchMyBookingsPage(api, { status: 'CONFIRMED', limit: 50 })).bookings.find((b) => b.instanceId !== booking.instanceId && b.cancel?.allowed);
    const canceled = await cancelBooking(api, { instanceId: other.instanceId });
    expect(canceled.ticket).toBeNull();
    const done = (await fetchMyBookingsPage(api, { status: 'COMPLETED', limit: 50 })).bookings[0];
    expect(done.ticket).toBeNull();
  });
});

// E13-T06 (ADR-035 D6; store R46, ADR-099): the place held for the first in line.
describe('waitlist offer (store R46)', () => {
  const ENTRY = { id: 'w1', slotId: 'slot_mock_2', resourceId: 'res_mock_court', storeId: 'st_mock_lunch', title: 'Sân cầu lông 1 giờ', startsAt: '2026-12-05T03:00:00Z', endsAt: '2026-12-05T04:00:00Z', quantity: 2, position: null };
  const at = (iso) => Date.parse(iso);

  it('words OFFERED and EXPIRED', () => {
    expect(waitlistStatusLabel('OFFERED')).toBe('Có chỗ giữ cho bạn');
    expect(waitlistStatusLabel('EXPIRED')).toBe('Đã hết hạn giữ chỗ');
    expect(waitlistStatusLabel('NOTIFIED')).toBe('Có chỗ rồi');
  });

  it('is live only while OFFERED and before holdExpiresAt, and lapsed once it ran out while the slot is ahead', () => {
    const offered = { ...ENTRY, status: 'OFFERED', holdExpiresAt: '2026-12-04T08:15:00Z' };
    expect(isOfferLive(offered, at('2026-12-04T08:14:59Z'))).toBe(true);
    expect(isOfferLive(offered, at('2026-12-04T08:15:00Z'))).toBe(false);
    expect(isOfferLive({ ...offered, holdExpiresAt: null }, at('2026-12-04T08:00:00Z'))).toBe(false);
    expect(isOfferLive({ ...offered, status: 'WAITING' }, at('2026-12-04T08:00:00Z'))).toBe(false);
    expect(isOfferLapsed(offered, at('2026-12-04T08:15:00Z'))).toBe(true);
    expect(isOfferLapsed(offered, at('2026-12-04T08:00:00Z'))).toBe(false);
    expect(isOfferLapsed({ ...offered, status: 'EXPIRED' }, at('2026-12-04T08:00:00Z'))).toBe(true);
    expect(isOfferLapsed({ ...offered, status: 'EXPIRED' }, at('2026-12-05T04:00:00Z'))).toBe(false);
    expect(isOfferLapsed({ ...ENTRY, status: 'WAITING' }, at('2026-12-04T08:00:00Z'))).toBe(false);
  });

  it('keeps an EXPIRED entry out of the places still sought and out of the slots waited for', async () => {
    const rows = [{ ...ENTRY, status: 'EXPIRED', holdExpiresAt: '2026-12-04T08:15:00Z' }, { ...ENTRY, id: 'w2', slotId: 'slot_mock_3', status: 'WAITING', position: 1, holdExpiresAt: null }].map((row) => ({ ...row, startsAt: '2099-01-01T03:00:00Z', endsAt: '2099-01-01T04:00:00Z' }));
    const stub = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: async (url, init) => (String(url).includes('/booking/me/waitlist') && (init?.method ?? 'GET') === 'GET' ? new Response(JSON.stringify({ data: rows, meta: null, errors: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }) : fetch(url, init)) });
    const queryClient = createQueryClient();
    const { result } = renderHook(() => useWaitlist(), { wrapper: ({ children }) => createElement(StorefrontProvider, { apiClient: stub, queryClient }, children) });
    await waitFor(() => expect(result.current.lapsed).toHaveLength(1));
    expect(result.current.entries.map((entry) => entry.id)).toEqual(['w2']);
    expect(result.current.lapsed[0].id).toBe('w1');
  });

  it('books by adding the slot to the cart with the entry\'s group size: the stall, its variant of the resource and the slotId', async () => {
    const api = client();
    useSessionStore.getState().setCustomerId('cus_1');
    useCartStore.setState(useCartStore.getInitialState(), true);
    const cluster = { id: 'cl_mock_ehome3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
    const queryClient = createQueryClient();
    const wrapper = ({ children }) => createElement(StorefrontProvider, { apiClient: api, queryClient }, children);
    const { result } = renderHook(() => useWaitlistOffer({ ...ENTRY, status: 'OFFERED', holdExpiresAt: '2099-01-01T00:00:00Z' }, { cluster }), { wrapper });
    await waitFor(() => expect(result.current.canBook).toBe(true));
    expect(result.current.stallId).toBe('stl_mock_lunch');
    let ok;
    await act(async () => { ok = await result.current.book(); });
    expect(ok).toBe(true);
    expect(result.current.booked).toBe(true);
    const entry = useCartStore.getState().entryFor('stl_mock_lunch');
    const { data } = await api.get(`/carts/${entry.cartId}`);
    expect(data.items[0]).toMatchObject({ variantId: 'var_mock_court_hour', quantity: 2 });
    expect(data.items[0].booking).toMatchObject({ slotId: 'slot_mock_2' });
  });

  it('cannot book without a store (an older read): the app falls back to the stall link', async () => {
    const api = client();
    const { result } = renderHook(() => useWaitlistOffer({ ...ENTRY, storeId: null, status: 'OFFERED', holdExpiresAt: '2099-01-01T00:00:00Z' }, { cluster: { id: 'cl_mock_ehome3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' } }), { wrapper: ({ children }) => createElement(StorefrontProvider, { apiClient: api, queryClient: createQueryClient() }, children) });
    expect(result.current.canBook).toBe(false);
  });
});
