// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { ErrorKind, createStorefrontApiClient } from '../api/storefront-api.js';
import { StorefrontProvider } from '../api/storefront-api.js';
import { createQueryClient } from '../query/query-client.js';
import { BOOKING_POLICY, RefundMode } from './booking-policy.js';
import { createStorefrontMockFetch } from '../mocks/index.js';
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
  waitlistStatusLabel,
} from './booking-lifecycle.js';
import { cancelPolicyText, leadTimeText, offerReasonText, refundStateText } from './booking-policy.js';
import { fetchMyBookingsPage } from './booking.js';

// R36 (provisional, ADR-023) against its mock: the policy values come from booking-policy.js.
const NOW = new Date('2026-11-23T05:30:00Z');
function client({ signedIn = true, bookingPolicy } = {}) {
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  if (signedIn) useSessionStore.getState().signIn('id-token-1');
  return createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: createStorefrontMockFetch({ now: () => NOW, bookingPolicy }) });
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

describe('reminder preferences (P5)', () => {
  it('starts opted out with the policy lead times, saves a valid choice and refuses an invalid one', async () => {
    const api = client();
    const first = await fetchReminderPreferences(api);
    expect(first).toMatchObject({ enabled: false, leadMinutes: [120], allowedLeadMinutes: [30, 120, 1440], availableChannels: ['WEB_PUSH'] });
    expect(await saveReminderPreferences(api, { enabled: true, leadMinutes: [30, 1440], channels: ['WEB_PUSH'] })).toMatchObject({ enabled: true, leadMinutes: [30, 1440] });
    expect((await fetchReminderPreferences(api)).enabled).toBe(true);
    expect(lifecycleReason(await failureOf(saveReminderPreferences(api, { enabled: true, leadMinutes: [7], channels: ['WEB_PUSH'] })))).toBe('invalidLeadMinutes');
    expect(lifecycleReason(await failureOf(saveReminderPreferences(api, { enabled: true, leadMinutes: [30], channels: ['ZNS'] })))).toBe('invalidChannel');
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
