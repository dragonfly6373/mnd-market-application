# E07-T07 Adopt the Built Booking Lifecycle Contract

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [07-booking-lifecycle.md](07-booking-lifecycle.md); master index [`tasks/README.md`](../README.md)
- **Specs & ADRs:** [ADR-024](../../adr/024-built-booking-lifecycle-contract.md) D1–D5; [ADR-023](../../adr/023-booking-buyer-lifecycle.md); Storefront SAD §4 J11
- **Backend Contracts:** backend ADR-082 (E17-T16, built on backend `sandbox/main` 67938e48); R36 answered; new request R37 `/contracts/backend-requests/MARKET-REQ-2026-12-03-waitlist-entry-display-fields.md`
- **Prerequisites:** E07-T01..T06 (approved); R36 built
- **Status:** approved (autopilot, 2026-12-03)

## Objective
Replace the provisional R36 shapes in `shared-logic`, `ui` and both apps with the built routes, fields and refusal reasons; the mock follows the real contract. Exclusions: a cancel-reason picker, waitlist group size.

## Acceptance Criteria
- [x] A Vietnamese line for every refusal reason of backend ADR-082 D10 (unit test).
- [x] The mock refuses as the backend does: `alreadyStarted`, `sameSlot`, `invalidQuantity`, `waitlistLimit` (20), two lead values, unknown waitlist ID `404`; waitlist entries carry no title or stall.
- [x] The refund line shows the amount with the discount note (ASSUMPTION of backend D5); the P2 confirmation no longer says "toàn bộ".
- [x] No "provisional" marker remains in code or tests of the lifecycle.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (90 files, 917 tests), `yarn build`, `npx playwright test --list` (web 112, Mini App 46). E2E host only (specs updated: confirmation text, "Bỏ chờ Đặt giờ").

## Implementation Steps
- [x] Read the notice, ADR-082 and the real DTOs; align adapters, mock, texts, tests; write R37.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 19)
- **Verified:** gates above on the working tree; MemAvailable 4.5 GiB. Host e2e of the changed specs pending.
- **References Consulted:** backend `BookingBuyerController`, `MyBooking`, `WaitlistView`, `ReminderPreferenceView`, ADR-082, the notice.
- **Changes:** `booking-lifecycle.js`, `booking-policy.js`, `booking.js`, `mocks/booking-lifecycle.mock.js`, `Bookings.jsx`, both `BookingsPage.jsx`, tests and e2e specs.
- **Blockers/Decisions:** R37 sent; backend ASSUMPTIONs listed in ADR-024 D5 need user confirmation.
- **Next:** host e2e; Option 7.
- **Host e2e (2026-12-03, run 20):** PASSED on host e2e at 786a764 (orchestrator, 2026-12-03): lint clean, vitest 918/918, build OK, buyer-web e2e 112/112, buyer-zalo-app 46/46 (`logs/host-gate-storefront-786a764.log` on the host).
