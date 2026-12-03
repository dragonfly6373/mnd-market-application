# ADR-024: Adopt the Built Booking Lifecycle Contract (R36)

**Status:** APPROVED (autopilot, 2026-12-03, run 19). Policies P1–P5 are decided by user decision 2026-12-03 (16a); this ADR decides no policy.
**Date:** 2026-12-03
**Supersedes in part:** [ADR-023](023-booking-buyer-lifecycle.md) D2 (the contract is no longer provisional), D4's "Đã hủy" refund wording and D6's entry fields (see below). The rest of ADR-023 stands.
**Backend records relied on** (read in `/mnd-store-api` `sandbox/main` at `67938e48`, quoted):
- backend ADR-082 D1: "`POST /booking/me/bookings/{instanceId}/cancel`, `POST /booking/me/bookings/{instanceId}/reschedule`, `POST /booking/slots/{slotId}/waitlist`, `GET /booking/me/waitlist`, `DELETE /booking/me/waitlist/{id}`, `GET`/`PUT /booking/me/reminder-preferences`. `GET /booking/me/bookings` gains `cancel`, `reschedule`, `refund`, `canceledBy` (additive)."
- backend ADR-082 D10: "cancel `cutoffPassed`, `alreadyStarted`, `notCancelable`; reschedule `cutoffPassed`, `limitReached`, `notReschedulable`, `alreadyStarted`, `differentResource`, `priceDiffers`, `slotFull`, `slotClosed`, `sameSlot`, `slotNotFound` (`404`); waitlist `slotNotFull`, `alreadyWaiting`, `slotClosed`, `slotStarted`, `waitlistLimit`, `invalidQuantity`; reminders `invalidLeadMinutes`, `invalidChannel`."
- `MARKET-NOTICE-2026-12-03-booking-buyer-lifecycle`: a second cancel "returns the canceled row, `200`"; cancel accepts `{}` or `{"reasonCode": changedPlans|foundAlternative|mistake|other}` (else `400 invalidReasonCode`); `WaitlistView` is `{id, slotId, resourceId, startsAt, endsAt, quantity, status, position, holdExpiresAt}` (`position` only while `WAITING`, `OFFERED` never set); `PUT` reminder preferences refuses more than one `leadMinutes` value; "Not built: automatic refund, waitlist hold, another-price reschedule, opt-out reminders, per-store cutoff."
- Real DTOs: `MyBooking`, `WaitlistView`, `ReminderPreferenceView`, `WaitlistRequest` (`quantity` 1–100), `CustomerCancelRequest`, `RescheduleRequest` in `modules/booking/dto`; `BookingBuyerController`.

## 1. Decisions

| # | Decision |
|---|---|
| D1 | The adapters, the mock and the texts follow the built contract; the word "provisional" is removed. `booking-policy.js` stays the one place of the policy values and equals `store.booking.lifecycle.*` (120 minutes, one change, lead 120 of 30/120/1440, Web Push). The real answer is always the row's `cancel`/`reschedule` offer. |
| D2 | Every reason of backend ADR-082 D10 has a Vietnamese line in `booking-lifecycle.js`; `alreadyCanceled` (ADR-023 D9) is dropped, because a repeat cancel is `200`. |
| D3 | A waitlist entry carries no title or stall: the list shows "Đặt giờ" with the time, and the opened-entry link leads to the home page ("Về trang chủ để đặt") until R37 (`MARKET-REQ-2026-12-03-waitlist-entry-display-fields`) adds `title` and `storeId`. Leaving an unknown entry (`404`) counts as left. |
| D4 | The refund line shows the backend's `refund.amount` with a note. **confirmed by user decision 2026-12-03 (E) (backend ADR-082 D5 assumption):** the amount is unit price × quantity before order-level discounts, so the note says the store confirms the final sum. The cancel confirmation no longer promises "toàn bộ số tiền": it says the store refunds, no automatic refund (P2). |
| D5 | Not built by the client: a cancel reason picker (`reasonCode`; deferred), quantity other than 1 on the waitlist (ADR-023 D6 ASSUMPTION stays). **Backend assumptions shown correctly, confirmed by user decision 2026-12-03 (E):** an expired cart hold does not notify the waitlist; one reminder lead per person; an unpriceable reschedule target answers `priceDiffers`; at most 20 live waitlist entries per person (`waitlistLimit`). |

## 2. Tasks Authorized
[E07-T07](../tasks/completed/E07-T07-adopt-built-lifecycle.md). Backend request: R37 (display fields on a waitlist entry).
