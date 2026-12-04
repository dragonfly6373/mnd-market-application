// Booking (slots) (Storefront SAD §4 J11, ADR-017 D3, D8, D9, D11; E05-T01). Built backend routes (Booking SAD §8; backend
// E17-T04, T10, T12, T13; the built code is the contract):
// - `GET /booking/resources/{resourceId}/availability?channelId&regionId&from&to` (a publishable key or a person):
//   `[{slotId, startsAt, endsAt, remaining, minParticipants, price {amount, currencyCode, source, discountBp,
//   nextChangeAt}}]`; `channelId` is required, `price` is set only when `regionId` is sent; `400 channelRequired`,
//   `invalidWindow`, `unknownRegion`; `422 regionNotServed` (reasons, ADR-075 D1); `404`.
// - `GET /booking/me/bookings?status&page&limit` (a person; limit at most 50): paginated `[{instanceId, orderId, slotId,
//   resourceId, startsAt, endsAt, quantity, status, title, storeId}]`, newest slot first; `title` and `storeId` since
//   backend E17-T13 (`title` is null when the resource no longer has a live variant); `400 invalidStatus`, `invalidPaging`.
// - The hold is the cart add-line with `slotId` (ADR-005, E05-T02/T03): not called here.
// Reasons of backend E17-T12 on booking refusals: `slotClosed`, `slotFull`, `slotNotFound`, `holdLapsed`, `channelRequired`,
// `invalidWindow`; of the pricing module: `unknownRegion`, `regionNotServed`; of the cart (ADR-069): `bookingPrepaidOnly`,
// `bookingLineNotMergeable`, `slotRequired`, `slotOnOrdinaryVariant`, `bookingStoreMismatch`. Messages are never matched.
// Built (backend E07-T25, ADR-075 D6): `booking {slotId, resourceId, startsAt, endsAt, holdExpiresAt}` on a cart line,
// `booking: null` on any other; `holdExpiresAt` is the stored expiry, so a released or lapsed hold still returns its facts
// and there is no `status` key (compare it with the clock: isHoldLapsed).
// Built (R35, backend E17-T14, backend ADR-075 §5; user decision 2026-12-02, ADR-019 D1, D3, D4): the booking-owned batch lookup
// `GET /booking/variants/resources?variantIds=a,b&channelId=` → `data: [{variantId, resourceId, kind, durationMinutes}]`, a
// non-bookable variant ABSENT; a publishable key or a person, `max-age=60`; `400 invalidVariantIds` for a blank list or over 50 IDs;
// a channel the key cannot reach is `200 []`; `kind` is `FACILITY`, `PRACTITIONER` or `SESSION`. The client never sends a price (ADR-001 D5) and stores no slot or hold (ADR-017 D11).
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { MARKET_TIME_ZONE } from '../utils/time-slot.js';

export const bookingKeys = createQueryKeys('booking');
export const availabilityKey = ({ resourceId, channelId, regionId = null, from = null, to = null }) => [...bookingKeys.all, 'availability', resourceId, channelId, regionId, from, to];
export const myBookingsKey = (status = null) => [...bookingKeys.all, 'mine', status];
/** The lookup is keyed by the sorted variant IDs and the channel (ADR-019 D4). */
export const variantResourcesKey = (variantIds, channelId = null) => [...bookingKeys.all, 'variant-resources', channelId, [...variantIds].sort()];

export const MY_BOOKINGS_PAGE_SIZE = 20;
/** The link between a variant and its resource changes rarely: fresh for a minute (the backend's `max-age=60`). */
export const VARIANT_RESOURCES_STALE_MS = 60 * 1000;
/** The built batch limit of the lookup (R35): at most 50 variant IDs per call; a longer menu is split. */
export const VARIANT_LOOKUP_LIMIT = 50;
/** The default and the longest availability window in days (ADR-017 D3; the backend allows at most 31). */
export const DEFAULT_WINDOW_DAYS = 7;
export const MAX_WINDOW_DAYS = 31;
/** Slots change quickly: availability is fresh for 15 seconds (ADR-017 D11). */
export const AVAILABILITY_STALE_MS = 15 * 1000;

export const BookingStatus = Object.freeze({ CONFIRMED: 'CONFIRMED', CHECKED_IN: 'CHECKED_IN', COMPLETED: 'COMPLETED', NO_SHOW: 'NO_SHOW', CANCELED: 'CANCELED' });
const STATUS_LABELS = new Map([
  [BookingStatus.CONFIRMED, 'Đã xác nhận'],
  [BookingStatus.CHECKED_IN, 'Đã check-in'],
  [BookingStatus.COMPLETED, 'Hoàn thành'],
  [BookingStatus.NO_SHOW, 'Vắng mặt'],
  [BookingStatus.CANCELED, 'Đã hủy'],
]);
export const isKnownBookingStatus = (status) => STATUS_LABELS.has(status);
/** The label of a status; an unknown status shows as it came (ADR-017 D8), and the screen warns once. */
export const bookingStatusLabel = (status) => STATUS_LABELS.get(status) ?? String(status);

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const optionalText = (value) => text(value) || null;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const instant = (value) => (typeof value === 'string' && ISO_INSTANT.test(value) && Number.isFinite(Date.parse(value)) ? value : null);
const wholeCount = (value) => (Number.isInteger(value) && value >= 0 ? value : null);

// --- read adapters ---------------------------------------------------------------------------------------------

/** The informational price of a slot (`null` without a region); the hold locks the real price. */
function toSlotPrice(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const amount = typeof raw.amount === 'string' ? Number(raw.amount) : raw.amount;
  const currencyCode = text(raw.currencyCode);
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || !currencyCode) return null;
  return { amount, currencyCode, markdown: raw.source === 'MARKDOWN', discountBp: Number.isInteger(raw.discountBp) ? raw.discountBp : null };
}

/** The open slots, soonest first; a row without an ID or a usable time range is dropped. A full slot has `remaining: 0`. */
export function toAvailableSlots(raw) {
  const rows = Array.isArray(raw) ? raw : [];
  return rows
    .map((row) => {
      const slotId = text(row?.slotId);
      const startsAt = instant(row?.startsAt);
      const endsAt = instant(row?.endsAt);
      if (!slotId || !startsAt || !endsAt || Date.parse(endsAt) <= Date.parse(startsAt)) return null;
      return { slotId, startsAt, endsAt, remaining: wholeCount(row.remaining) ?? 0, minParticipants: Number.isInteger(row.minParticipants) && row.minParticipants > 1 ? row.minParticipants : null, price: toSlotPrice(row.price) };
    })
    .filter(Boolean)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

/**
 * The `cancel` or `reschedule` offer of a my-bookings row (backend ADR-082): `{allowed, reason, cutoffAt, changesLeft}`, or null when the
 * backend does not send it (then no action is shown, ADR-023 D2).
 */
export function toBookingOffer(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.allowed !== 'boolean') return null;
  return { allowed: raw.allowed, reason: optionalText(raw.reason), cutoffAt: instant(raw.cutoffAt), changesLeft: Number.isInteger(raw.changesLeft) && raw.changesLeft >= 0 ? raw.changesLeft : null };
}

/** The refund of a canceled row (R36 A): `{state, amount}`, or null. `amount` is the backend's whole VND number, or null. */
export function toBookingRefund(raw) {
  const state = text(raw?.state);
  if (!state) return null;
  const amount = typeof raw.amount?.amount === 'string' ? Number(raw.amount.amount) : raw.amount?.amount;
  return { state, amount: typeof amount === 'number' && Number.isFinite(amount) && amount >= 0 && raw.amount.currencyCode === 'VND' ? amount : null };
}

const TICKET_TOKEN = /^[A-Za-z0-9_-]{1,128}$/;
/**
 * The booking's QR ticket (store R47, ADR-100): `{ token, expiresAt }`, or null (the booking is not confirmed or its slot has ended). The token is
 * opaque and carries no booking or customer data: draw it as it came, never parse, log or store it (query cache only). A reschedule answers a new one.
 */
export function toBookingTicket(raw) {
  const token = typeof raw?.token === 'string' ? raw.token : '';
  const expiresAt = instant(raw?.expiresAt);
  return TICKET_TOKEN.test(token) && expiresAt ? { token, expiresAt } : null;
}

/** Whether the ticket can still be shown at `now`: present and its slot has not ended. */
export const isTicketLive = (ticket, now = Date.now()) => Boolean(ticket) && Date.parse(ticket.expiresAt) > new Date(now).getTime();

/** One booking of the buyer; `title` and `storeId` are null until the backend sends them (E17-T13). */
export function toMyBooking(row) {
  const instanceId = text(row?.instanceId);
  const startsAt = instant(row?.startsAt);
  const endsAt = instant(row?.endsAt);
  const status = text(row?.status);
  if (!instanceId || !startsAt || !endsAt || !status) return null;
  return {
    instanceId,
    orderId: optionalText(row.orderId),
    slotId: optionalText(row.slotId),
    resourceId: optionalText(row.resourceId),
    startsAt,
    endsAt,
    quantity: Number.isInteger(row.quantity) && row.quantity > 0 ? row.quantity : 1,
    status,
    title: optionalText(row.title),
    storeId: optionalText(row.storeId),
    // Backend ADR-082 D1; absent on an older backend, then no action is shown (ADR-023 D2).
    cancel: toBookingOffer(row.cancel),
    reschedule: toBookingOffer(row.reschedule),
    refund: toBookingRefund(row.refund),
    canceledBy: row.canceledBy === 'customer' || row.canceledBy === 'store' ? row.canceledBy : null,
    ticket: toBookingTicket(row.ticket),
  };
}

/** The kinds of bookable resource the backend stores (R35: `kind` as stored); anything else is `other`. */
export const ResourceKind = Object.freeze({ FACILITY: 'FACILITY', PRACTITIONER: 'PRACTITIONER', SESSION: 'SESSION', OTHER: 'other' });
const RESOURCE_KINDS = new Set([ResourceKind.FACILITY, ResourceKind.PRACTITIONER, ResourceKind.SESSION]);
/** `kind` as the backend stores it, or `other` for a value this client does not know (a new kind never hides a bookable variant). */
export const toResourceKind = (raw) => (RESOURCE_KINDS.has(raw) ? raw : ResourceKind.OTHER);

/** The booking facts of one lookup entry (R35: `{resourceId, kind, durationMinutes}`), or null: an ordinary variant. */
export function toVariantBooking(raw) {
  const resourceId = text(raw?.resourceId);
  if (!resourceId) return null;
  return { resourceId, kind: toResourceKind(raw.kind), durationMinutes: Number.isInteger(raw.durationMinutes) && raw.durationMinutes > 0 ? raw.durationMinutes : null };
}

/** The slot of a booking line in the cart (backend E07-T25), or null: an ordinary line (`booking: null`). `holdExpiresAt` is null only if the backend omits it. */
export function toLineBooking(raw) {
  const slotId = text(raw?.slotId);
  const startsAt = instant(raw?.startsAt);
  const endsAt = instant(raw?.endsAt);
  if (!slotId || !startsAt || !endsAt) return null;
  return { slotId, resourceId: optionalText(raw.resourceId), startsAt, endsAt, holdExpiresAt: instant(raw.holdExpiresAt) };
}

/** Whether the hold of a booking line has run out at `now`: its stored expiry is not after the clock. A hold with no expiry is not judged lapsed. */
export function isHoldLapsed(booking, now = new Date()) {
  if (!booking?.holdExpiresAt) return false;
  return Date.parse(booking.holdExpiresAt) <= new Date(now).getTime();
}

// --- pure helpers ----------------------------------------------------------------------------------------------

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: MARKET_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
/** The market day of an instant: `YYYY-MM-DD`. */
export const marketDay = (iso) => dayFormat.format(new Date(iso));

/** Slots grouped by market day, days ascending: `[{ day, slots }]` (the day tabs of ADR-017 D3). */
export function groupSlotsByDay(slots) {
  const byDay = new Map();
  for (const slot of slots) {
    const day = marketDay(slot.startsAt);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(slot);
  }
  return [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, daySlots]) => ({ day, slots: daySlots }));
}

/** The largest quantity one slot takes: its `remaining`, and at least 0 (ADR-017 D4). */
export const maxSlotQuantity = (slot) => Math.max(slot?.remaining ?? 0, 0);

/** The availability window `{ from, to }` (ISO instants) for `days` days from `now`; the backend allows at most 31 (ADR-017 D3). */
export function availabilityWindow(now, days = 7) {
  const span = Math.min(Math.max(Math.trunc(days), 1), 31);
  return { from: new Date(now).toISOString(), to: new Date(new Date(now).getTime() + span * 24 * 60 * 60 * 1000).toISOString() };
}

/** Whether a booking is upcoming at `now`: it has not ended and is not canceled, completed or a no-show (the filter "Sắp tới"). */
export function isUpcomingBooking(booking, now) {
  if (booking.status === BookingStatus.CANCELED || booking.status === BookingStatus.COMPLETED || booking.status === BookingStatus.NO_SHOW) return false;
  return Date.parse(booking.endsAt) > new Date(now).getTime();
}

// --- refusals --------------------------------------------------------------------------------------------------

export const BookingProblem = Object.freeze({
  SIGN_IN: 'sign-in',
  NOT_FOUND: 'not-found',
  SLOT_FULL: 'slot-full',
  SLOT_CLOSED: 'slot-closed',
  HOLD_LAPSED: 'hold-lapsed',
  REGION_NOT_SERVED: 'region-not-served',
  PREPAID_ONLY: 'prepaid-only',
  PROGRAMMING: 'programming',
  OFFLINE: 'offline',
  FAILED: 'failed',
});

const BY_REASON = new Map([
  ['slotFull', BookingProblem.SLOT_FULL],
  ['slotClosed', BookingProblem.SLOT_CLOSED],
  ['slotNotFound', BookingProblem.NOT_FOUND],
  ['holdLapsed', BookingProblem.HOLD_LAPSED],
  ['unknownRegion', BookingProblem.REGION_NOT_SERVED],
  ['regionNotServed', BookingProblem.REGION_NOT_SERVED],
  ['bookingPrepaidOnly', BookingProblem.PREPAID_ONLY],
  ['bookingLineNotMergeable', BookingProblem.SIGN_IN],
  // The client sends none of these on purpose: a programming error, shown generically and warned (ADR-017 D9).
  ['slotRequired', BookingProblem.PROGRAMMING],
  ['slotOnOrdinaryVariant', BookingProblem.PROGRAMMING],
  ['bookingStoreMismatch', BookingProblem.PROGRAMMING],
  ['channelRequired', BookingProblem.PROGRAMMING],
  ['invalidWindow', BookingProblem.PROGRAMMING],
]);

/** The booking problem a refusal names by its `reason`, or null: a refusal without a booking reason is not one (E05-T03). */
export function bookingReasonProblem(error) {
  for (const entry of error?.errors ?? []) {
    if (entry.reason && BY_REASON.has(entry.reason)) return BY_REASON.get(entry.reason);
  }
  return null;
}

/** The problem a failed booking call is, for the screen to word: the `reason` first, then the status; messages are never matched. */
export function bookingProblem(error) {
  const named = bookingReasonProblem(error);
  if (named) return named;
  switch (error?.kind) {
    case ErrorKind.NETWORK: return BookingProblem.OFFLINE;
    case ErrorKind.UNAUTHORIZED:
    case ErrorKind.FORBIDDEN: return BookingProblem.SIGN_IN;
    case ErrorKind.NOT_FOUND: return BookingProblem.NOT_FOUND;
    // Without a reason, a `409` on add-line is a full or closed slot (ADR-017 D9) and a `422` a region the store does not serve.
    case ErrorKind.CONFLICT: return BookingProblem.SLOT_FULL;
    case ErrorKind.UNPROCESSABLE: return BookingProblem.REGION_NOT_SERVED;
    default: return BookingProblem.FAILED;
  }
}

/** The Vietnamese line for a problem (ADR-017 D3, D9). */
export function bookingProblemText(problem) {
  switch (problem) {
    case BookingProblem.SIGN_IN: return 'Vui lòng đăng nhập để đặt giờ.';
    case BookingProblem.NOT_FOUND: return 'Không tìm thấy lịch.';
    case BookingProblem.SLOT_FULL:
    case BookingProblem.SLOT_CLOSED: return 'Giờ này đã hết chỗ, vui lòng chọn giờ khác.';
    case BookingProblem.HOLD_LAPSED: return 'Giữ chỗ đã hết hạn, vui lòng chọn lại giờ.';
    case BookingProblem.REGION_NOT_SERVED: return 'Dịch vụ này chưa phục vụ khu vực của bạn.';
    case BookingProblem.PREPAID_ONLY: return 'Đặt giờ chỉ thanh toán trước, không thanh toán khi nhận.';
    case BookingProblem.OFFLINE: return 'Bạn đang ngoại tuyến. Vui lòng thử lại khi có mạng.';
    default: return 'Chưa đặt được giờ. Vui lòng thử lại.';
  }
}

// --- calls -----------------------------------------------------------------------------------------------------

/**
 * The open slots of one resource for a cluster: `channelId` is the cluster's `salesChannelId` and `regionId` its region
 * (ADR-003 D3, ADR-017 D3); both are the cluster's, never guessed from the device. `from` and `to` are ISO instants.
 */
export async function fetchAvailability(apiClient, { resourceId, channelId, regionId = null, from = null, to = null, signal }) {
  const query = { channelId };
  if (regionId) query.regionId = regionId;
  if (from) query.from = from;
  if (to) query.to = to;
  const { data } = await apiClient.get(`/booking/resources/${encodeURIComponent(resourceId)}/availability`, { query, signal });
  return toAvailableSlots(data);
}

/** One page of the buyer's bookings: `{ bookings, page, hasMore }`; without a usable `meta`, a full page means there may be more. */
export async function fetchMyBookingsPage(apiClient, { status = null, page = 0, limit = MY_BOOKINGS_PAGE_SIZE, signal } = {}) {
  const query = { page, limit };
  if (status) query.status = status;
  const { data, meta } = await apiClient.get('/booking/me/bookings', { query, signal });
  const raw = Array.isArray(data) ? data : [];
  const hasMore = meta && Number.isFinite(meta.total) && Number.isFinite(meta.limit) ? (page + 1) * meta.limit < meta.total : raw.length >= limit;
  return { bookings: raw.map(toMyBooking).filter(Boolean), page, hasMore };
}

// --- hooks -----------------------------------------------------------------------------------------------------

/** The slots of a resource; never stale-by-focus beyond 15 s, refetched on focus (ADR-017 D11). Reads nothing without `enabled`. */
export function useAvailability({ resourceId, channelId, regionId = null, from = null, to = null }, { enabled = true } = {}) {
  const apiClient = useApiClient();
  return useQuery({
    queryKey: availabilityKey({ resourceId, channelId, regionId, from, to }),
    queryFn: ({ signal }) => fetchAvailability(apiClient, { resourceId, channelId, regionId, from, to, signal }),
    enabled: enabled && Boolean(resourceId) && Boolean(channelId),
    staleTime: AVAILABILITY_STALE_MS,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

/** The buyer's bookings, paged; waits for a session. A booking repeated on a later page is shown once. */
export function useMyBookings({ status = null } = {}) {
  const apiClient = useApiClient();
  const signedIn = useSessionStore((s) => s.status) === SessionStatus.SIGNED_IN;
  const query = useInfiniteQuery({
    queryKey: myBookingsKey(status),
    queryFn: ({ pageParam, signal }) => fetchMyBookingsPage(apiClient, { status, page: pageParam, signal }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: signedIn,
  });
  const seen = new Set();
  const bookings = (query.data?.pages ?? []).flatMap((p) => p.bookings).filter((b) => (seen.has(b.instanceId) ? false : seen.add(b.instanceId)));
  return { ...query, bookings };
}

// --- variant → resource lookup (R35, built; ADR-019 D1, D3, D4) ------------------------------------------

/**
 * The lookup answer as `Map<variantId, { resourceId, kind, durationMinutes }>`. A variant absent from the answer is
 * ordinary (R35 proposes absence, not `null`); an entry without a variant or resource ID is dropped, and the first
 * entry of a variant wins.
 */
export function toVariantResources(raw) {
  const resources = new Map();
  for (const row of Array.isArray(raw) ? raw : []) {
    const variantId = text(row?.variantId);
    const booking = toVariantBooking(row);
    if (variantId && booking && !resources.has(variantId)) resources.set(variantId, booking);
  }
  return resources;
}

/**
 * Which of `variantIds` are bookable (R35): the variants on screen (blanks and repeats dropped), in batches of at most
 * 50 IDs (one call for a usual menu), with the cluster's `channelId` when known. Resolves to the merged map of
 * `toVariantResources`. A failed batch fails the whole lookup (the page then shows every variant as ordinary).
 */
export async function fetchVariantResources(apiClient, { variantIds, channelId = null, signal }) {
  const ids = [...new Set(variantIds.map(text).filter(Boolean))];
  const resources = new Map();
  for (let start = 0; start < ids.length; start += VARIANT_LOOKUP_LIMIT) {
    const query = { variantIds: ids.slice(start, start + VARIANT_LOOKUP_LIMIT).join(',') };
    if (channelId) query.channelId = channelId;
    const { data } = await apiClient.get('/booking/variants/resources', { query, signal });
    for (const [variantId, booking] of toVariantResources(data)) if (!resources.has(variantId)) resources.set(variantId, booking);
  }
  return resources;
}

/**
 * The bookable variants among `variantIds` (R35): `{ resources, ... }` where `resources` is the map of
 * `toVariantResources`, empty while loading and after a failure. A failed lookup never blocks the menu (ADR-019 D4):
 * every variant stays ordinary and `error` is set for the page to warn once.
 */
export function useVariantResources({ variantIds, channelId = null }) {
  const apiClient = useApiClient();
  const ids = [...new Set(variantIds.map(text).filter(Boolean))];
  const query = useQuery({
    queryKey: variantResourcesKey(ids, channelId),
    queryFn: ({ signal }) => fetchVariantResources(apiClient, { variantIds: ids, channelId, signal }),
    enabled: ids.length > 0,
    staleTime: VARIANT_RESOURCES_STALE_MS,
    retry: 1,
  });
  return { ...query, resources: query.data ?? EMPTY_RESOURCES };
}
const EMPTY_RESOURCES = new Map();

/**
 * The availability of one resource for a cluster over the next `days` days from the moment the picker opened
 * (ADR-017 D3, D11). `from` is fixed per mount, so the query key stays stable while the picker is open; a longer
 * window ("Xem ngày khác") is a new key.
 */
export function useSlotAvailability({ resourceId, cluster, days = DEFAULT_WINDOW_DAYS }) {
  const [openedAt] = useState(() => new Date());
  const { from, to } = availabilityWindow(openedAt, days);
  return useAvailability({ resourceId, channelId: cluster?.salesChannelId ?? null, regionId: cluster?.regionId ?? null, from, to });
}

/** The refusals after which the slots on screen are out of date: the picker reads the availability again (ADR-017 D9). */
const REFETCH_AFTER = new Set([BookingProblem.SLOT_FULL, BookingProblem.SLOT_CLOSED, BookingProblem.NOT_FOUND, BookingProblem.HOLD_LAPSED]);

/**
 * The picker's state on a stall page (ADR-017 D4, D9): which listing variant is being booked, the hold (the cart add-line
 * with `slotId`, through `add` of useAddToCart) and the refusal it got. A refused add keeps the picker open with the
 * Vietnamese line for its `reason` and, for a slot refusal, reads the availability again. `onHeld(listing)` runs after a hold.
 * @param {{ stall: object, cluster: object|null, add: Function, clearError?: () => void, onHeld?: (listing: object) => void }} options
 */
export function useSlotPicking({ stall, cluster, add, clearError = () => {}, onHeld = () => {} }) {
  const queryClient = useQueryClient();
  const [picking, setPicking] = useState(null);
  const [problem, setProblem] = useState(null);
  const [busy, setBusy] = useState(false);

  const open = useCallback(
    (listing, variantId, booking) => {
      clearError();
      setProblem(null);
      setPicking({ listing, variantId, booking });
    },
    [clearError],
  );
  const close = useCallback(() => {
    setProblem(null);
    setPicking(null);
  }, []);
  const confirm = useCallback(
    async ({ slotId, quantity }) => {
      setBusy(true);
      setProblem(null);
      try {
        const result = await add({ stall, cluster, variantId: picking.variantId, quantity, slotId });
        if (result.ok) {
          setPicking(null);
          onHeld(picking.listing);
        } else if (!result.kept) {
          // The refusal is worded in the picker, not as a page error.
          clearError();
          const refused = bookingProblem(result.error);
          setProblem(bookingProblemText(refused));
          if (REFETCH_AFTER.has(refused)) await queryClient.invalidateQueries({ queryKey: [...bookingKeys.all, 'availability'] });
        }
      } finally {
        setBusy(false);
      }
    },
    [add, stall, cluster, picking, clearError, onHeld, queryClient],
  );
  return { picking, open, close, confirm, busy, problem };
}
