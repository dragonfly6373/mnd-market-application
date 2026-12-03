# ADR-023: Buyer Booking Lifecycle (Self-Cancel, Reschedule, Waitlist, Reminders)

**Status:** APPROVED (autopilot, 2026-12-03) for the client design and the provisional mock only. **The policies P1–P5 are OPEN (needs user decision):** nothing here decides them. The decision to build the lifecycle is the **user decision 2026-12-03** (decision 16: "UNPARK Option 5, the buyer booking lifecycle: self-cancellation, rescheduling, waitlist entry and reminder preferences, to complete the end-to-end customer booking flow").
**Date:** 2026-12-03
**Scope:** "Lịch đặt của tôi" (J11) and the slot picker on both apps: a cancel action, a reschedule flow, "Báo khi có chỗ" on a full slot, and reminder preferences. Amends [ADR-017](017-booking-client.md) §2 D8 and §3 (see its §5 dated note) and the backend's user-approved ADR-043 D9 and §3 (self-cancellation, rescheduling, automatic refunds and reminders deferred to backend E08-T04/T05 and E15); no backend file is edited.
**Backend records relied on** (read in `/mnd-store-api` `sandbox/main`, quoted):
- backend ADR-043 D9: "After the order exists, only store staff cancel a booking, with a reason, and capacity returns to the slot. The refund is a separate staff action on the existing `POST /payments/refund` (E07-T11), and booking holds no money state. Customer self-cancellation of a placed order, rescheduling, automatic refunds, and forfeit policies wait for E08-T04/T05." §3 Deferred: "Customer self-cancellation after ordering, rescheduling, automatic refunds, no-show forfeits …", "reminders (E15 notifications)".
- backend ADR-043 D7 (holds belong to the cart; checkout renews them) and D12 (prepaid only).
- `BookingStorefrontController` (`/booking`): only `GET /resources/{resourceId}/availability`, `GET /variants/resources` and `GET /me/bookings`; `BookingInstanceController`: staff `POST /stores/{storeId}/bookings/{instanceId}/cancel` with a reason. `MyBooking` has no cancel, refund or reschedule field. Statuses: `CONFIRMED`, `CHECKED_IN`, `COMPLETED`, `NO_SHOW`, `CANCELED`.
- `PaymentController` `POST /payments/refund` (E07-T11): a staff session with `payment.manage` that "consumes a `PAYMENT_REFUND` proof bound to the payment"; a buyer cannot call it. Backend ADR-060 snapshots the VietQR payee: the money of a `vietqr_direct` order goes to the seller's account.
- backend ADR-077, ADR-078: cash is not offered for a booking cart; ADR-078 adds only a staff schedule read. Neither touches the buyer lifecycle.
- Backend E08-T04/T05 are returns/claims and financial history; no brief covers a booking lifecycle. Web Push to the buyer exists (backend ADR-050; `WebPushTemplates`); Zalo ZNS is not live.
**Backend requests:** [MARKET-REQ-2026-12-03-booking-buyer-lifecycle](/contracts/backend-requests/MARKET-REQ-2026-12-03-booking-buyer-lifecycle.md) (R36, written under `/contracts/backend-requests/`). Everything below is built on its PROVISIONAL mock.
**Tasks:** [Epic 07](../tasks/completed/07-booking-lifecycle.md): E07-T01..T06.

---

## 1. Decisions

| # | Decision | Detail |
|---|---|---|
| D1 | Build scope | **User decision 2026-12-03:** self-cancel of a placed booking, reschedule to another slot, waitlist on a full slot, reminder preferences. Not in this ADR: a hold with a countdown without a cart, QR tickets, check-in, no-show forfeits (ADR-017 §3 stays deferred for those). |
| D2 | Contract = R36, provisional | Additive `cancel`, `reschedule`, `refund`, `canceledBy` on each `GET /booking/me/bookings` row; `POST /booking/me/bookings/{instanceId}/cancel`; `POST …/reschedule {slotId}`; `POST /booking/slots/{slotId}/waitlist {quantity}`, `GET /booking/me/waitlist`, `DELETE /booking/me/waitlist/{id}`; `GET`/`PUT /booking/me/reminder-preferences`. The mock (`booking-lifecycle.mock.js`) mirrors the request, is marked provisional, and is the only source until the backend accepts and builds it. A backend without the row fields shows no action (absent = not offered). |
| D3 | Policy values in one module | `packages/shared-logic/src/booking/booking-policy.js` holds every unsettled value (P1–P5) with `ASSUMPTION (needs user confirmation)` markers: cutoff, refund wording, reschedule limits, waitlist mode, reminder lead times and channel default. The mock enforces the same module, the confirmation texts read it, and the real decision is made by the backend's answers (`cancel.allowed`, `cutoffAt`, `refund`). A user answer changes this one file. |
| D4 | Cancel | A "Hủy lịch" button on each upcoming `CONFIRMED` booking whose `cancel.allowed` is true; the button's accessible name starts with its visible text. It opens `ConfirmDialog` that states the policy in words (the cutoff `cutoffAt` as a time, the refund line of P2) before the call; "Giữ lịch" is the safe action. The call is idempotent (a repeat answers the canceled row). After it the row shows "Đã hủy" and the refund line from `refund.state` ("Chờ gian hàng hoàn tiền", "Đã hoàn tiền", "Không hoàn tiền", none). A row with `cancel.allowed: false` shows the reason in words ("Đã quá hạn hủy lúc HH:mm"). The client never computes or sends a refund amount. |
| D5 | Reschedule | "Đổi giờ" on a booking whose `reschedule.allowed` is true opens the existing slot picker for the booking's `resourceId` (title "Đổi giờ", button "Đổi sang giờ này", quantity fixed to the booking's, the current slot excluded). The call is `POST …/reschedule {slotId}`; a refusal is worded from its `reason` (`slotFull`, `slotClosed`, `cutoffPassed`, `limitReached`, `priceDiffers`, `differentResource`, `notReschedulable`), the availability is read again after a slot refusal, and `changesLeft` is shown when present. |
| D6 | Waitlist | On a full slot the picker shows "Báo khi có chỗ" (outside the radio, so the radio stays disabled) for a signed-in buyer; it calls `POST …/waitlist {quantity}` with the quantity of 1 (ASSUMPTION: the buyer's group size is asked in a later iteration). "Lịch đặt của tôi" lists the entries ("Đang chờ chỗ", `GET /booking/me/waitlist`) with "Bỏ chờ". A `NOTIFIED` or `OFFERED` entry shows "Có chỗ rồi" with a link to the stall to book (P4 option A: first to book wins). The picker reads the availability again after the join. |
| D7 | Reminder preferences | A panel on "Lịch đặt của tôi": a switch "Nhắc lịch" and a radio group of lead times from `allowedLeadMinutes`; saved with `PUT`. The channel is Web Push; on the Mini App (no Web Push, Zalo ZNS not live) the panel says so and saves nothing. The panel never subscribes by itself: it points to the existing notification settings when the browser has no push subscription. |
| D8 | State and cache | Server state in TanStack Query. A cancel or reschedule invalidates `myBookingsKey` and the availability queries; a waitlist change invalidates the waitlist list and the availability. Preferences are one query, saved optimistically-never (the saved object replaces the cache). Nothing is stored on the device (ADR-017 D11). |
| D9 | Refusals | Every refusal's `reason` is read first (ADR-017 D9 pattern), never the message: new reasons `cutoffPassed`, `notCancelable`, `alreadyCanceled`, `limitReached`, `notReschedulable`, `differentResource`, `priceDiffers`, `slotNotFull`, `alreadyWaiting`, `slotStarted`, `invalidLeadMinutes`, `invalidChannel` have Vietnamese lines in `booking.js`; an unknown refusal gets the generic line. |
| D10 | Accessibility and platforms | Visible text is part of every accessible name (the lesson of the host e2e at 55cfa2f); actions sit outside the row's order link (no button in an `<a>`); dialogs are native modal `<dialog>`s (ADR-002). Both apps use the same shared components and hooks; the only platform difference is D7's channel. |

## 2. OPEN policies (need user decision)

The storefront recommends; **none is decided**. R36 lists the same five for the backend, which must not decide them either. The value in `booking-policy.js` is the recommended default marked ASSUMPTION.

| # | Policy | Options | Recommended default (not decided) |
|---|---|---|---|
| P1 | Self-cancel cutoff before the slot start | (a) none; (b) 2 hours; (c) 24 hours; (d) per store or resource set by staff | (b) 2 hours, store-configurable later. OPEN (needs user decision) |
| P2 | Refund on a self-cancel of a prepaid booking (VietQR; COD does not exist for a booking) | (a) automatic full refund; (b) refund executed by the store's staff, buyer sees "Chờ gian hàng hoàn tiền"; (c) none | (b) full amount before the cutoff, because the VietQR money is in the seller's account and `POST /payments/refund` is staff-only with a step-up proof; (a) needs a new buyer-triggered refund path. OPEN (needs user decision) |
| P3 | Reschedule | same resource only? same price only (no payment change)? how many times? until which cutoff? | same resource, same price, once per booking, same cutoff as P1. OPEN (needs user decision) |
| P4 | Waitlist | (A) notify-only, first to book wins; (B) automatic hold for the first in line with a timeout | (A); (B) needs a hold outside the cart (ADR-043 D7). OPEN (needs user decision) |
| P5 | Reminders | lead times and channel; opt-in or opt-out | opt-in, one reminder 2 hours before (allowed 30 minutes, 2 hours, 24 hours), Web Push only. OPEN (needs user decision) |

## 3. Deferred and Rejected

- **Deferred:** a hold for the first in line (P4 B); asking the group size when joining a waitlist; Zalo ZNS reminders; cancel with a reason code chosen by the buyer; a rating prompt after a completed booking; QR tickets and staff check-in views.
- **Rejected:** computing a refund, a cutoff or an eligibility on the client as the authority (the backend answers; the client's config only words the text and drives the mock); showing a cancel button on a backend that does not send `cancel`; a button inside the order link.

## 4. Tasks Authorized

[Epic 07](../tasks/completed/07-booking-lifecycle.md): E07-T01 adapters, policy module and mock; E07-T02 cancel; E07-T03 reschedule; E07-T04 waitlist; E07-T05 reminder preferences; E07-T06 gate.
