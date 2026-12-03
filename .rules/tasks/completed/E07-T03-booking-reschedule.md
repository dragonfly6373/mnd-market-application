# E07-T03 Reschedule a Booking

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [07-booking-lifecycle.md](07-booking-lifecycle.md); master index [`tasks/README.md`](../README.md)
- **Specs & ADRs:** [ADR-023](../../adr/023-booking-buyer-lifecycle.md) D5, D9; Storefront SAD §4 J11; [ADR-017](../../adr/017-booking-client.md) §5 (user decision 2026-12-03)
- **Backend Contracts:** open request R36 `/contracts/backend-requests/MARKET-REQ-2026-12-03-booking-buyer-lifecycle.md` (PROVISIONAL mock; backend ADR-043 D7, D9 amended by the user decision 2026-12-03)
- **Prerequisites:** E05-T05 (my bookings, approved); R36 not built: provisional mock
- **Status:** approved (autopilot, 2026-12-03)

## Objective
"Đổi giờ" opens the slot picker for the booking's resource with the booking's quantity and the current slot left out; `POST …/reschedule {slotId}` only.

## Acceptance Criteria
- [x] SlotPicker props `title`, `confirmLabel`, `fixedQuantity`, `excludeSlotId`, `notice` (component tests); the stall page's use is unchanged.
- [x] Only the slot is sent; the new time and the remaining changes show (page tests).
- [x] A slot refusal is worded inside the picker and the availability is read again.
- [x] Gates as T01.

## Implementation Steps
- [x] SlotPicker generalization, `useBookingActions`, page flow, tests.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 18)
- **Verified:** see the Epic 07 gate ledger ([E07-T06](E07-T06-epic-gate.md)): `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, `npx playwright test --list`. E2E is host only and was not run here.
- **References Consulted:** backend ADR-043 D7, D9, §3; `BookingStorefrontController`, `BookingInstanceController`, `PaymentController`; ADR-017, ADR-023.
- **Blockers/Decisions:** policies P1–P5 decided by user decision 2026-12-03 (ADR-023 §2); R36 was built later the same day (backend ADR-082), adopted by E07-T07.
- **Next:** host e2e of `booking-lifecycle.spec.js` in both apps; user answers on P1–P5.

### 2026-12-03 (Session 2, autopilot run 19)
- **Verified:** PASSED on host e2e at 70d60ce (orchestrator, 2026-12-03): buyer-web 112/112, lint clean. The Docker image build, the nginx start and the TLS-proxy check stay host-only.
- **Decisions:** policies P1–P5 decided by user decision 2026-12-03 (16a: "Booking policies ALL APPROVED as the defaults"); see [ADR-023](../../adr/023-booking-buyer-lifecycle.md) §2.
