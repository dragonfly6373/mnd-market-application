// The buyer's booking lifecycle (ADR-023; Storefront SAD §4 J11). The routes are the BUILT R36 contract: backend ADR-082 and
// `BookingBuyerController` (backend E17-T16); the mock `mocks/booking-lifecycle.mock.js` follows it. The backend decides every
// policy (cutoff, refund, limits: `booking-policy.js` words the texts and drives the mock); the client never sends a price, a
// refund amount or a cutoff, and stores nothing on the device. Signed-in people only; another person's booking is `404`.
// - `POST /booking/me/bookings/{instanceId}/cancel` `{}` → `200` the row (`status: CANCELED`, `canceledBy: "customer"`, `refund`); a repeat answers the row.
// - `POST /booking/me/bookings/{instanceId}/reschedule` `{slotId}` → `200` the row with the new slot (same `instanceId`).
// - `POST /booking/slots/{slotId}/waitlist` `{quantity}` → `201` an entry (no title or stall); `GET /booking/me/waitlist`; `DELETE /booking/me/waitlist/{id}` (`204`, `404` for an unknown ID).
// - `GET`/`PUT /booking/me/reminder-preferences` `{enabled, leadMinutes (one value), channels}` with `allowedLeadMinutes`, `availableChannels`.
// Refusals carry `errors[0].reason`; a message is never matched.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useAddToCart } from '../carts/carts.js';
import { useListings } from '../listings/listings.js';
import { fetchStallByStore, stallByStoreKey } from '../stalls/stalls.js';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { bookingKeys, bookingProblem, bookingProblemText, toMyBooking, useSlotAvailability, useVariantResources } from './booking.js';

/** The largest group the picker offers for a waitlist (ADR-035 D8). CONFIRMED by user decision 2026-12-04: the slot's capacity is not on the availability read; the store refuses a larger group with `invalidQuantity`. */
export const WAITLIST_GROUP_MAX = 20;
export const waitlistKey = (status = null) => [...bookingKeys.all, 'waitlist', status];
export const reminderPreferencesKey = () => [...bookingKeys.all, 'reminder-preferences'];

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const optionalText = (value) => text(value) || null;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const instant = (value) => (typeof value === 'string' && ISO_INSTANT.test(value) && Number.isFinite(Date.parse(value)) ? value : null);

// --- waitlist entries ------------------------------------------------------------------------------------------

export const WaitlistStatus = Object.freeze({ WAITING: 'WAITING', NOTIFIED: 'NOTIFIED', OFFERED: 'OFFERED', EXPIRED: 'EXPIRED', CANCELED: 'CANCELED', FULFILLED: 'FULFILLED' });
const WAITLIST_LABELS = new Map([
  [WaitlistStatus.WAITING, 'Đang chờ chỗ'],
  [WaitlistStatus.NOTIFIED, 'Có chỗ rồi'],
  [WaitlistStatus.OFFERED, 'Có chỗ giữ cho bạn'],
  [WaitlistStatus.EXPIRED, 'Đã hết hạn giữ chỗ'],
  [WaitlistStatus.CANCELED, 'Đã bỏ chờ'],
  [WaitlistStatus.FULFILLED, 'Đã đặt được'],
]);
export const waitlistStatusLabel = (status) => WAITLIST_LABELS.get(status) ?? String(status);
/** An entry the buyer still has: waiting, or told a place opened (the others are history). */
export const isOpenWaitlistEntry = (entry) => entry.status === WaitlistStatus.WAITING || entry.status === WaitlistStatus.NOTIFIED || entry.status === WaitlistStatus.OFFERED;
/** A place opened for the entry (P4 A: first to book wins; with a hold, the first in line is `OFFERED`). */
export const isWaitlistOpened = (entry) => entry.status === WaitlistStatus.NOTIFIED || entry.status === WaitlistStatus.OFFERED;
/**
 * A place is held for the entry now (ADR-035 D6, store R46): `OFFERED` and `holdExpiresAt` still ahead of `now`. The store converts the offer when the
 * buyer adds that slot to the cart; after `holdExpiresAt` the entry reads `EXPIRED` and a late add is refused `slotFull`.
 */
export const isOfferLive = (entry, now = Date.now()) => entry.status === WaitlistStatus.OFFERED && Boolean(entry.holdExpiresAt) && Date.parse(entry.holdExpiresAt) > new Date(now).getTime();
/** An offer that ran out: `EXPIRED`, or `OFFERED` past `holdExpiresAt` before the next read; only while the slot has not ended. */
export const isOfferLapsed = (entry, now = Date.now()) => {
  const slotAhead = Date.parse(entry.endsAt) > new Date(now).getTime();
  return slotAhead && (entry.status === WaitlistStatus.EXPIRED || (entry.status === WaitlistStatus.OFFERED && !isOfferLive(entry, now)));
};

/** One waitlist entry (backend ADR-082 D6; `title`, `storeId`, `stallId` are not sent today, see R37), or null without an ID, status and time range. */
export function toWaitlistEntry(row) {
  const id = text(row?.id);
  const slotId = text(row?.slotId);
  const startsAt = instant(row?.startsAt);
  const endsAt = instant(row?.endsAt);
  const status = text(row?.status);
  if (!id || !slotId || !startsAt || !endsAt || !status) return null;
  return {
    id,
    slotId,
    resourceId: optionalText(row.resourceId),
    startsAt,
    endsAt,
    quantity: Number.isInteger(row.quantity) && row.quantity > 0 ? row.quantity : 1,
    status,
    position: Number.isInteger(row.position) && row.position > 0 ? row.position : null,
    holdExpiresAt: instant(row.holdExpiresAt),
    title: optionalText(row.title),
    storeId: optionalText(row.storeId),
    stallId: optionalText(row.stallId),
  };
}

// --- reminder preferences --------------------------------------------------------------------------------------

/** The saved reminder preferences (R36 E); the lists are whole numbers and channel names, anything else is dropped. */
export function toReminderPreferences(raw) {
  const numbers = (list) => (Array.isArray(list) ? [...new Set(list.filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b) : []);
  const names = (list) => (Array.isArray(list) ? [...new Set(list.map(text).filter(Boolean))] : []);
  return {
    enabled: raw?.enabled === true,
    leadMinutes: numbers(raw?.leadMinutes),
    allowedLeadMinutes: numbers(raw?.allowedLeadMinutes),
    channels: names(raw?.channels),
    availableChannels: names(raw?.availableChannels),
  };
}

// --- refusals --------------------------------------------------------------------------------------------------

/** The `reason` a lifecycle refusal names, or null (the first entry with one). */
export function lifecycleReason(error) {
  for (const entry of error?.errors ?? []) if (typeof entry.reason === 'string' && entry.reason) return entry.reason;
  return null;
}

const REASON_TEXT = new Map([
  ['cutoffPassed', 'Đã quá hạn, không thể thực hiện nữa.'],
  ['notCancelable', 'Lịch này không thể hủy.'],
  ['alreadyStarted', 'Lịch này đã bắt đầu, không thể thay đổi nữa.'],
  ['sameSlot', 'Đây là giờ bạn đang đặt, vui lòng chọn giờ khác.'],
  ['limitReached', 'Bạn đã hết lượt đổi giờ cho lịch này.'],
  ['notReschedulable', 'Lịch này không thể đổi giờ.'],
  ['differentResource', 'Chỉ đổi được sang giờ của cùng dịch vụ.'],
  ['priceDiffers', 'Giờ này có giá khác, vui lòng chọn giờ cùng giá.'],
  ['slotFull', 'Giờ này đã hết chỗ, vui lòng chọn giờ khác.'],
  ['slotClosed', 'Giờ này đã đóng, vui lòng chọn giờ khác.'],
  ['slotNotFound', 'Không tìm thấy giờ này.'],
  ['slotNotFull', 'Giờ này còn chỗ, bạn có thể đặt ngay.'],
  ['alreadyWaiting', 'Bạn đang chờ giờ này rồi.'],
  ['waitlistLimit', 'Bạn đang chờ quá nhiều giờ. Hãy bỏ bớt một giờ rồi thử lại.'],
  ['invalidQuantity', 'Số người vượt quá sức chứa của giờ này. Hãy giảm số người rồi thử lại.'],
  ['invalidReasonCode', 'Lý do hủy không hợp lệ.'],
  ['slotStarted', 'Giờ này đã bắt đầu.'],
  ['invalidLeadMinutes', 'Thời gian nhắc không hợp lệ.'],
  ['invalidChannel', 'Kênh nhắc không hợp lệ.'],
]);
/** Reasons after which the slots on screen are out of date: the availability is read again. */
const SLOT_REASONS = new Set(['slotFull', 'slotClosed', 'slotNotFound', 'slotNotFull', 'slotStarted']);
export const isSlotRefusal = (error) => SLOT_REASONS.has(lifecycleReason(error));

/** The Vietnamese line for a failed lifecycle call: the `reason` first, then the status; messages are never matched. */
export function lifecycleProblemText(error) {
  const reason = lifecycleReason(error);
  if (reason && REASON_TEXT.has(reason)) return REASON_TEXT.get(reason);
  switch (error?.kind) {
    case ErrorKind.NETWORK: return 'Bạn đang ngoại tuyến. Vui lòng thử lại khi có mạng.';
    case ErrorKind.UNAUTHORIZED:
    case ErrorKind.FORBIDDEN: return 'Vui lòng đăng nhập lại.';
    case ErrorKind.NOT_FOUND: return 'Không tìm thấy lịch này.';
    default: return 'Chưa thực hiện được. Vui lòng thử lại.';
  }
}

// --- calls -----------------------------------------------------------------------------------------------------

const bookingPath = (instanceId) => `/booking/me/bookings/${encodeURIComponent(instanceId)}`;

/** Cancels a booking of the buyer; resolves to the updated row. A repeat answers the canceled row (R36 B). */
export async function cancelBooking(apiClient, { instanceId }) {
  const { data } = await apiClient.post(`${bookingPath(instanceId)}/cancel`, {});
  return toMyBooking(data);
}

/** Moves a booking to another slot (R36 C); resolves to the updated row. The client sends only the slot. */
export async function rescheduleBooking(apiClient, { instanceId, slotId }) {
  const { data } = await apiClient.post(`${bookingPath(instanceId)}/reschedule`, { slotId });
  return toMyBooking(data);
}

/** Joins the waitlist of a full slot (R36 D); resolves to the entry. */
export async function joinWaitlist(apiClient, { slotId, quantity = 1 }) {
  const { data } = await apiClient.post(`/booking/slots/${encodeURIComponent(slotId)}/waitlist`, { quantity });
  return toWaitlistEntry(data);
}

/** Leaves a waitlist (R36 D); idempotent. */
export async function leaveWaitlist(apiClient, { id }) {
  try {
    await apiClient.delete(`/booking/me/waitlist/${encodeURIComponent(id)}`);
  } catch (error) {
    // `404` for an unknown ID: the entry is already gone, which is what leaving wants.
    if (error?.kind !== ErrorKind.NOT_FOUND) throw error;
  }
}

export async function fetchWaitlist(apiClient, { status = null, signal } = {}) {
  const query = { page: 0, limit: 50 };
  if (status) query.status = status;
  const { data } = await apiClient.get('/booking/me/waitlist', { query, signal });
  return (Array.isArray(data) ? data : []).map(toWaitlistEntry).filter(Boolean);
}

export async function fetchReminderPreferences(apiClient, { signal } = {}) {
  const { data } = await apiClient.get('/booking/me/reminder-preferences', { signal });
  return toReminderPreferences(data);
}

/** Saves the preferences (R36 E); the body is the three settings only. Resolves to the saved object. */
export async function saveReminderPreferences(apiClient, { enabled, leadMinutes, channels }) {
  const { data } = await apiClient.put('/booking/me/reminder-preferences', { enabled: Boolean(enabled), leadMinutes, channels });
  return toReminderPreferences(data);
}

// --- hooks -----------------------------------------------------------------------------------------------------

const useSignedIn = () => useSessionStore((s) => s.status) === SessionStatus.SIGNED_IN;

/** After a change to a booking or a slot, what is on screen is out of date: the buyer's bookings, waitlist and availability. */
function useRefreshBookings() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: bookingKeys.all });
}

/** `mutate({ instanceId })`; `error` is for `lifecycleProblemText`. */
export function useCancelBooking() {
  const apiClient = useApiClient();
  const refresh = useRefreshBookings();
  return useMutation({ mutationFn: (input) => cancelBooking(apiClient, input), onSuccess: refresh });
}

/** `mutate({ instanceId, slotId })`. After a slot refusal the availability is read again. */
export function useRescheduleBooking() {
  const apiClient = useApiClient();
  const refresh = useRefreshBookings();
  return useMutation({ mutationFn: (input) => rescheduleBooking(apiClient, input), onSuccess: refresh, onError: (error) => (isSlotRefusal(error) ? refresh() : undefined) });
}

/** `mutate({ slotId, quantity })`. */
export function useJoinWaitlist() {
  const apiClient = useApiClient();
  const refresh = useRefreshBookings();
  return useMutation({ mutationFn: (input) => joinWaitlist(apiClient, input), onSuccess: refresh, onError: (error) => (isSlotRefusal(error) || lifecycleReason(error) === 'alreadyWaiting' ? refresh() : undefined) });
}

/** `mutate({ id })`. */
export function useLeaveWaitlist() {
  const apiClient = useApiClient();
  const refresh = useRefreshBookings();
  return useMutation({ mutationFn: (input) => leaveWaitlist(apiClient, input), onSuccess: refresh });
}

/** The buyer's open waitlist entries (waits for a session). */
export function useWaitlist({ enabled = true } = {}) {
  const apiClient = useApiClient();
  const signedIn = useSignedIn();
  const query = useQuery({ queryKey: waitlistKey(), queryFn: ({ signal }) => fetchWaitlist(apiClient, { signal }), enabled: signedIn && enabled, retry: 1 });
  const rows = query.data ?? [];
  // `entries` are the places still sought; `lapsed` are offers that ran out (shown read-only, ADR-035 D6) and never count as waiting.
  return { ...query, entries: rows.filter((entry) => isOpenWaitlistEntry(entry) && !isOfferLapsed(entry)), lapsed: rows.filter((entry) => isOfferLapsed(entry)) };
}

/**
 * Booking a place held for the first in line (ADR-035 D6; store R46, ADR-099 D4): there is no claim route, the offer converts when the buyer adds that
 * slot to the cart (same request as the slot picker: the stall's variant of the entry's resource, the entry's group size and the `slotId`). The
 * entry names its store and resource only, so the stall, its menu and the booking lookup are read to find the variant; while they load, or when
 * the variant is not on the first page of the menu, `canBook` is false and the app links to the stall instead. `booked` is true once the cart holds it.
 * @param {object} entry an OFFERED waitlist entry
 * @param {{ cluster: object|null, enabled?: boolean }} options `enabled` only for a live offer
 */
export function useWaitlistOffer(entry, { cluster, enabled = true }) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const active = enabled && Boolean(entry.storeId) && Boolean(cluster);
  const stallQuery = useQuery({ queryKey: stallByStoreKey(entry.storeId), queryFn: ({ signal }) => fetchStallByStore(apiClient, entry.storeId, { signal }), enabled: active, staleTime: 5 * 60 * 1000 });
  const stall = stallQuery.data ?? null;
  const menu = useListings({ clusterId: stall?.clusterId ?? null, stallId: stall?.id ?? null, enabled: active && Boolean(stall) });
  const variantIds = (menu.data?.pages ?? []).flatMap((page) => page.items).flatMap((listing) => listing.variants.map((variant) => variant.id));
  const lookup = useVariantResources({ variantIds, channelId: cluster?.salesChannelId ?? null });
  const variantId = variantIds.find((id) => lookup.resources.get(id)?.resourceId === entry.resourceId) ?? null;
  const { add, error } = useAddToCart();
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(false);
  const book = async () => {
    if (!stall || !variantId) return false;
    setBusy(true);
    const result = await add({ stall, cluster, variantId, quantity: entry.quantity, slotId: entry.slotId });
    setBusy(false);
    // The store turned the offer into the cart hold: the entry is `FULFILLED`; a refusal (the offer ran out) also changes it.
    queryClient.invalidateQueries({ queryKey: waitlistKey() });
    setBooked(result.ok);
    return result.ok;
  };
  const problem = error ? bookingProblemText(bookingProblem(error)) : null;
  return { canBook: Boolean(stall && variantId), stallId: stall?.id ?? null, busy, booked, problem, book };
}

/**
 * The reminder preferences and the save (ADR-023 D7). `supportedChannels` are the channels this app can deliver (the web: Web
 * Push; the Mini App: none yet); the preferences are never saved when none of the backend's channels is supported.
 */
export function useReminderPreferences({ supportedChannels }) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const signedIn = useSignedIn();
  const query = useQuery({ queryKey: reminderPreferencesKey(), queryFn: ({ signal }) => fetchReminderPreferences(apiClient, { signal }), enabled: signedIn, retry: 1 });
  const save = useMutation({ mutationFn: (input) => saveReminderPreferences(apiClient, input), onSuccess: (saved) => queryClient.setQueryData(reminderPreferencesKey(), saved) });
  const usable = (query.data?.availableChannels ?? []).filter((channel) => supportedChannels.includes(channel));
  return { ...query, preferences: query.data ?? null, usableChannels: usable, save };
}

/**
 * The page state of the cancel and reschedule actions (ADR-023 D4, D5): which booking is being asked about, the one-line result
 * for the page (`message`: `{ tone: 'ok'|'error', text }`), and the reschedule picker's refusal. `cluster` is the buyer's
 * selected cluster, whose channel and region the availability needs (ADR-003 D3); without one the picker explains.
 */
export function useBookingActions({ cluster = null } = {}) {
  const cancel = useCancelBooking();
  const move = useRescheduleBooking();
  const [cancelTarget, setCancelTarget] = useState(null);
  const [moveTarget, setMoveTarget] = useState(null);
  const [moveProblem, setMoveProblem] = useState(null);
  const [message, setMessage] = useState(null);

  const askCancel = useCallback((booking) => {
    setMessage(null);
    setCancelTarget(booking);
  }, []);
  const abortCancel = useCallback(() => setCancelTarget(null), []);
  const confirmCancel = useCallback(async () => {
    const target = cancelTarget;
    setCancelTarget(null);
    try {
      await cancel.mutateAsync({ instanceId: target.instanceId });
      setMessage({ tone: 'ok', text: 'Đã hủy lịch.' });
    } catch (error) {
      setMessage({ tone: 'error', text: lifecycleProblemText(error) });
    }
  }, [cancel, cancelTarget]);

  const askMove = useCallback((booking) => {
    setMessage(null);
    setMoveProblem(null);
    setMoveTarget(booking);
  }, []);
  const abortMove = useCallback(() => {
    setMoveProblem(null);
    setMoveTarget(null);
  }, []);
  const confirmMove = useCallback(
    async ({ slotId }) => {
      setMoveProblem(null);
      try {
        await move.mutateAsync({ instanceId: moveTarget.instanceId, slotId });
        setMoveTarget(null);
        setMessage({ tone: 'ok', text: 'Đã đổi giờ.' });
      } catch (error) {
        setMoveProblem(lifecycleProblemText(error));
      }
    },
    [move, moveTarget],
  );
  /** The picker's `useSlots`: the slots of the booked resource for the cluster (a hook, called by the picker). */
  const useMoveSlots = (days) => useSlotAvailability({ resourceId: moveTarget?.resourceId ?? null, cluster, days });

  return {
    message,
    dismissMessage: () => setMessage(null),
    cancelTarget,
    askCancel,
    abortCancel,
    confirmCancel,
    cancelBusy: cancel.isPending,
    moveTarget,
    askMove,
    abortMove,
    confirmMove,
    moveBusy: move.isPending,
    moveProblem,
    useMoveSlots,
    moveNotice: cluster ? null : 'Hãy chọn chợ của bạn ở trang chủ để xem giờ trống.',
  };
}

/**
 * The waitlist calls of the slot picker (ADR-023 D6, ADR-035 D8): `join(slot, groupSize)` for a full slot, the slot IDs the buyer already waits for
 * (from the server, so a reload keeps them), the call's refusal in words, and which slot is being joined.
 */
export function useSlotWaitlist({ enabled = true } = {}) {
  const list = useWaitlist({ enabled });
  const join = useJoinWaitlist();
  const [problem, setProblem] = useState(null);
  const [busySlotId, setBusySlotId] = useState(null);
  const waiting = new Set(list.entries.map((entry) => entry.slotId));
  const joinSlot = async (slot, groupSize = 1) => {
    setProblem(null);
    setBusySlotId(slot.slotId);
    try {
      await join.mutateAsync({ slotId: slot.slotId, quantity: groupSize });
    } catch (error) {
      setProblem(lifecycleProblemText(error));
    } finally {
      setBusySlotId(null);
    }
  };
  return { waiting, join: joinSlot, busySlotId, problem, clearProblem: () => setProblem(null) };
}
