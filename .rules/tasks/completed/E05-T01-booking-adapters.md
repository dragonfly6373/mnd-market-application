# E05-T01 Booking adapters and mocks

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [05-booking.md](../05-booking.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-017](../../adr/017-booking-client.md) D3, D8, D9, D11; [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D5; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J11
- **Backend Contracts:** built `GET /booking/resources/{id}/availability`, `GET /booking/me/bookings` (backend E17-T04, T10), booking refusal `reason`s (E17-T12, approved in the backend); `title` and `storeId` on my bookings (E17-T13: present in the built `MyBooking` DTO, task record not yet in the backend's `completed/`); **not built:** R30 variant `booking {…}` (parked for a user decision), R31 cart line `booking {…}` (E07-T25)
- **Prerequisites:** Epic 02 phase B (approved)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
`shared-logic/src/booking/booking.js`: adapters, pure helpers, refusal mapping, calls and hooks for availability and my bookings; `mocks/booking.mock.js` shaped like the built routes; query keys; unit tests. No screens: the slot picker (E05-T02) is blocked, the cart line (E05-T03), checkout rules (E05-T04) and `/bookings` (E05-T05) come later.

## Acceptance Criteria
- [x] `toAvailableSlots`, `toMyBooking`, price, status labels (unknown status shown as it came); an unusable row is dropped (`booking.test.js`).
- [x] `fetchAvailability` sends `channelId` (required) and `regionId`, `from`, `to`; `fetchMyBookingsPage` pages with `limit` at most 50 and an optional `status`; hooks `useAvailability` (stale 15 s) and `useMyBookings` (paged, de-duplicated).
- [x] `bookingProblem` reads the `reason` (`slotFull`, `slotClosed`, `slotNotFound`, `holdLapsed`, `unknownRegion`, `regionNotServed`, `bookingPrepaidOnly`, `bookingLineNotMergeable`, `slotRequired`, `slotOnOrdinaryVariant`, `bookingStoreMismatch`, `channelRequired`, `invalidWindow`) then the status; messages are never matched.
- [x] Pure helpers: market-day grouping (Asia/Ho_Chi_Minh, not UTC), the quantity cap, the 31-day window, "upcoming".
- [x] Provisional adapters `toVariantBooking` (R30) and `toLineBooking` (R31) are marked provisional and not mocked into the listing or cart reads.
- [x] Mock: availability (`400 channelRequired`, `invalidWindow`, `unknownRegion`; `422 regionNotServed`; `404`), my bookings (paging, `status`, `invalidStatus`, `invalidPaging`, `title`, `storeId`).
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (72 files, 734 tests), `yarn build`, `npx playwright test --list` (web 82, Zalo 34; no new e2e: no screen).
- [x] No secrets or personal data stored or logged; no slot or hold stored on the client.

## Implementation Steps
- [x] Read ADR-017, plan §5, the built controller and DTOs (`BookingStorefrontController`, `AvailableSlot`, `SlotPrice`, `MyBooking`, `BookingRefusalReasons`).
- [x] Implement the adapters, hooks, mock and tests; run the gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 9)
- **Verified:** lint, deps, vitest (72 files, 734 tests), build clean; MemAvailable 4.8 GiB.
- **References Consulted:** ADR-017, ADR-018 D5, the built booking module in `/mnd-store-api` (read-only).
- **Changes:** `shared-logic/src/booking/booking.js` and `.test.js`; `mocks/booking.mock.js`, registered in `createStorefrontMockFetch`; exports in `index.js`. Also fixed the survey mock, which read its query as properties of `URLSearchParams` (always undefined, so the answered list ignored `page` and `limit`).
- **Blockers/Decisions:** the mock's `res_mock_*` resource IDs and slot times are fictional. The ADR-017 D3 text says `400 unknownRegion` and `422 regionNotServed` are codes; the built contract sends them as `reason`s on `400` and `422` (ADR-018 D5): the client reads them as reasons. `409` without a reason is read as a full slot (ADR-017 D9). ASSUMPTION (needs user confirmation): `UNPROCESSABLE` without a reason is read as "region not served". `slotNotFound` is read as `NOT_FOUND` ("Không tìm thấy lịch").
- **Next:** E05-T05 (my bookings screen) is the next task that does not need R30; E05-T02 stays blocked on the user decision.
