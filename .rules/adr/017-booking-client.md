# ADR-017: Booking (Slots) in the Storefront

**Status:** APPROVED (autopilot, 2026-12-02). D1 is the user's decision; D2–D12 are autopilot design choices, and the product choices among them are marked confirmed by user decision 2026-12-03.
**Date:** 2026-12-02
**Scope:** The buyer's side of the backend's built booking module: slot availability for a bookable product, a booking line in the cart (the cart holds the slot), checkout of a cart that has one, and "my bookings".
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J11, §9; [plan](../plans/buyer-feedback-booking-plan.md) §5
**Related ADRs:** ADR-001 D5, D6; ADR-005 (cart contract); ADR-006 (checkout); ADR-011 (offered payment methods only)
**Backend records relied on:** [Booking SAD](../backend-api/specs/02-12_SAD_Booking_Management.md) §8, §14; backend ADR-043 (D12 prepaid only; D5, D7 deferrals), ADR-046 D4, D7, ADR-072; the built `BookingStorefrontController`, `AddCartLineItemRequest.slotId`, `CartBookingRules`.
**Backend requests:** R30 bookable variant discovery (`MARKET-REQ-2026-12-02-bookable-variant-discovery.md`, moved to `/contracts/backend-requests/processed/`) (Blocking), R31 cart booking line fields (`MARKET-REQ-2026-12-02-cart-booking-line-fields.md`, moved to `/contracts/backend-requests/processed/`), R32 booking refusal reasons (`MARKET-REQ-2026-12-02-booking-refusal-reasons.md`, moved to `/contracts/backend-requests/processed/`), R33 my bookings display fields (`MARKET-REQ-2026-12-02-my-bookings-display-fields.md`, moved to `/contracts/backend-requests/processed/`)
**Tasks:** [Epic 05](../tasks/completed/05-booking.md)

---

## 1. Problem

The backend sells bookable variants (a court, a session): `GET /booking/resources/{resourceId}/availability` lists open slots, `POST /carts/{cartId}/line-items` with a `slotId` holds a slot, checkout renews the hold, and `GET /booking/me/bookings` lists the buyer's bookings. There is no storefront route to hold a slot on its own: holds exist only through the cart. The built contract has four gaps: nothing on a listing variant says it is bookable or names its resource (R30, blocking); the cart read has no slot or hold expiry (R31); refusals are told apart by message (R32); a booking row has IDs only (R33).

## 2. Decisions

| # | Decision | Detail |
|---|---|---|
| D1 | Build scope C | **User decision 2026-12-02:** booking (slots): availability (pass the cluster's `regionId`; backend decision: query parameter `regionId`, `400 unknownRegion`, `422 regionNotServed`), holds, booking lines in the cart and checkout, and "my bookings". |
| D2 | Where a booking starts | A bookable variant on the stall page shows "Chọn giờ" instead of "Thêm". It is recognised by the `booking {resourceId, kind, durationMinutes}` of a listing variant (R30); until R30 is answered the field comes from a provisional mock. A variant without it is ordinary and never gets a `slotId`. |
| D3 | Availability | `GET /booking/resources/{resourceId}/availability?channelId=<cluster salesChannelId>&regionId=<cluster regionId>&from&to` (ISO-8601 with offset). The storefront already stores both IDs per cluster (ADR-003 D3). Window: today for 7 days by default (the server default), "Xem ngày khác" moves the window up to the backend's 31-day maximum. The slot picker shows the day tabs, then slots: start–end time (market time zone, ADR-001 D11), "Còn n chỗ" from `remaining`, "Hết chỗ" at `0` (disabled), and the price from `price` (`amount`, `currencyCode`) with "Giá giảm" when `source` is `MARKDOWN`. The price is informational; the hold locks the real price. `minParticipants` shows "Cần tối thiểu n người". `400 unknownRegion` and `422 regionNotServed` show "Dịch vụ này chưa phục vụ khu vực của bạn" and no slots; `404` shows "Không tìm thấy lịch"; `400 invalidWindow` cannot happen from our own controls. |
| D4 | Hold = add to cart | Choosing a slot and a quantity (1 up to `remaining`, not above) calls the cart add-line `POST /carts/{cartId}/line-items {variantId, quantity, slotId}` of ADR-005. That call is the hold (backend decision: holds are made by the cart). A guest cart is refused for a booking line (`bookingLineNotMergeable`, backend), so the client requires sign-in **before** showing the picker's confirm button (ADR-004). The stall rule of ADR-001 D6 (one stall per cart) is unchanged. |
| D5 | The line in the cart | A booking line shows the slot (day, start–end), the quantity, the locked unit price and, when the cart read carries it (R31), "Giữ chỗ đến HH:mm". Quantity changes are allowed (the backend adjusts the hold) only up to the slot's remaining places; a refusal shows the reason and keeps the line. Removing a line releases the hold (backend). A lapsed hold is discovered at checkout (`409`) and offers "Chọn lại giờ" (removes the line, reopens the picker). **Confirmed by user decision 2026-12-03:** no countdown timer, only the expiry time (R31 gives it; absent → no text). |
| D6 | Checkout | A cart with a booking line is prepaid only: `bookingPrepaidOnly` (`422`, with the additive `reason`, backend ADR-069) means cash on delivery is refused. The client already offers only the cart's `paymentMethods` (ADR-011), so it hides cash when the cart has a booking line and also handles `bookingPrepaidOnly` if it arrives. A booking line's fulfillment is not a delivery: **Confirmed by user decision 2026-12-03:** the fulfillment mode step still applies as built (the backend has no booking-specific mode), and the stall's modes are offered unchanged. |
| D7 | After payment | The order page and payment page of ADR-007 are unchanged. The confirmation of a booking is the order plus "my bookings". |
| D8 | My bookings | Route `/bookings` ("Lịch đặt của tôi"), in the account menu and, on the Mini App, beside orders: `GET /booking/me/bookings?status&page&limit=20` newest slot first, "Xem thêm"; filter chips "Sắp tới" (client-side from `startsAt`), "Đã qua"; each row: title (R33; until then the resource's order link "Đơn #…" with the date), day, start–end, quantity and the status label. Statuses seen in code: `CONFIRMED` "Đã xác nhận", `CHECKED_IN` "Đã check-in", `COMPLETED` "Hoàn thành", `NO_SHOW` "Vắng mặt", `CANCELED` "Đã hủy"; an unknown status shows the raw status once warned (as orders do). The row links to the order. No cancel or reschedule button: the backend defers self-cancellation (backend ADR-043 D7). |
| D9 | Refusals | `409` on add-line (slot full, closed, lapsed hold) → "Giờ này đã hết chỗ, vui lòng chọn giờ khác" and the availability is refetched; `400 slotRequired` / `slotOnOrdinaryVariant` / `bookingStoreMismatch` are programming errors → generic message and a warning; `403 signInRequired` → sign-in. The `reason` of R32 is read when present; never message text. |
| D10 | Platform | Same shared components and routes on both apps. The Mini App has no browser history sharing; nothing else differs. |
| D11 | State | Availability is server state (TanStack Query), refetched on focus and after a refused add, `staleTime` 15 s (slots change quickly). No slot or hold is stored on the client; the cart store keeps only what ADR-005 already keeps. The backend owns capacity, the hold and the price; the client never sends a price (ADR-001 D5). |
| D12 | Accessibility | The slot list is a radio group per day (`role="radiogroup"`), each slot a labelled radio with its time, places left and price in the accessible name; a full slot is `aria-disabled`. Day tabs are a `tablist`. |

## 3. Deferred and Rejected

- **Deferred:** self-cancellation and rescheduling (backend defers); a standalone hold with a countdown; waitlists; staff or check-in views; booking reminders; QR tickets; participant details forms.
- **Rejected:** sending a price or a hold ID from the client; holding a slot in a guest cart; sending `regionId` guessed from the device instead of the cluster.

## 4. Tasks Authorized

[Epic 05](../tasks/completed/05-booking.md): E05-T01..T06.

## 5. Dated Note: Amendment by User Decision 2026-12-03 (decision 16)

The body above is unchanged. **User decision 2026-12-03** (autopilot run 18) unparks the buyer booking lifecycle: self-cancellation, rescheduling, waitlist entry and reminder preferences. This amends §2 D8 and §3 ("no cancel or reschedule button; deferred", "Deferred: self-cancellation and rescheduling; waitlists; booking reminders"). It also amends the backend's user-approved ADR-043 D9 (self-cancellation, rescheduling and refunds deferred to backend E08-T04/T05); no backend file is edited. The replacement is [ADR-023](023-booking-buyer-lifecycle.md), whose policy values stay OPEN until the user answers. "Deferred: a standalone hold with a countdown; staff or check-in views; QR tickets; participant details forms" remains deferred.

> Dated note 2026-12-03 (run 19): the booking lifecycle policies P1–P5 of ADR-023 were decided by user decision 2026-12-03 (16a, all approved as the defaults); D8's "no buyer self-cancel" stays superseded by ADR-023.
