# E07-T02 Cancel a Booking

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [07-booking-lifecycle.md](07-booking-lifecycle.md); master index [`tasks/README.md`](../README.md)
- **Specs & ADRs:** [ADR-023](../../adr/023-booking-buyer-lifecycle.md) D4, D9, D10; Storefront SAD §4 J11; [ADR-017](../../adr/017-booking-client.md) §5 (user decision 2026-12-03)
- **Backend Contracts:** open request R36 `/contracts/backend-requests/MARKET-REQ-2026-12-03-booking-buyer-lifecycle.md` (PROVISIONAL mock; backend ADR-043 D7, D9 amended by the user decision 2026-12-03)
- **Prerequisites:** E05-T05 (my bookings, approved); R36 not built: provisional mock
- **Status:** approved (autopilot, 2026-12-03)

## Objective
A "Hủy lịch" action on each upcoming confirmed booking whose offer allows it, a confirmation that states the cutoff and the refund, the canceled row with who canceled and the refund line, in both apps.

## Acceptance Criteria
- [x] The button appears only when `cancel.allowed`; named from its visible text; outside the order link (component and page tests).
- [x] The dialog states the cutoff and refund; "Giữ lịch" sends nothing; "Hủy lịch" sends one POST (page tests, both apps).
- [x] A refusal is worded by its reason and keeps the booking.
- [x] e2e `booking-lifecycle.spec.js` (both apps) lists; host run pending.
- [x] Gates as T01.

## Implementation Steps
- [x] `BookingList` actions, `BookingCancelDialog`, pages, tests.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 18)
- **Verified:** see the Epic 07 gate ledger ([E07-T06](E07-T06-epic-gate.md)): `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, `npx playwright test --list`. E2E is host only and was not run here.
- **References Consulted:** backend ADR-043 D7, D9, §3; `BookingStorefrontController`, `BookingInstanceController`, `PaymentController`; ADR-017, ADR-023.
- **Blockers/Decisions:** policies P1–P5 OPEN (ADR-023 §2); R36 not accepted or built by the backend.
- **Next:** host e2e of `booking-lifecycle.spec.js` in both apps; user answers on P1–P5.
