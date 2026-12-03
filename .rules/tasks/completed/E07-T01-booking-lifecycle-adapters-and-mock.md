# E07-T01 Booking Lifecycle Adapters, Policy Module and Mock

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [07-booking-lifecycle.md](07-booking-lifecycle.md); master index [`tasks/README.md`](../README.md)
- **Specs & ADRs:** [ADR-023](../../adr/023-booking-buyer-lifecycle.md) D1–D3, D8, D9; Storefront SAD §4 J11; [ADR-017](../../adr/017-booking-client.md) §5 (user decision 2026-12-03)
- **Backend Contracts:** open request R36 `/contracts/backend-requests/MARKET-REQ-2026-12-03-booking-buyer-lifecycle.md` (PROVISIONAL mock; backend ADR-043 D7, D9 amended by the user decision 2026-12-03)
- **Prerequisites:** E05-T05 (my bookings, approved); R36 not built: provisional mock
- **Status:** approved (autopilot, 2026-12-03)

## Objective
`shared-logic`: the R36 row fields, the lifecycle calls and hooks, `booking-policy.js` (one home for P1–P5 ASSUMPTIONs), and the provisional mock `booking-lifecycle.mock.js` (ledger per mock fetch). Exclusions: UI.

## Acceptance Criteria
- [x] `toMyBooking` reads `cancel`, `reschedule`, `refund`, `canceledBy`; absent gives null (unit tests).
- [x] Calls and hooks for cancel, reschedule, waitlist, reminder preferences; refusals worded by `reason`.
- [x] The mock enforces booking-policy.js; a different policy changes its answers (unit tests).
- [x] Gates: lint, check:deps, vitest, build.
- [x] No secrets; nothing stored on the device; no price or refund amount sent.

## Implementation Steps
- [x] Read backend booking controllers, ADR-043, `PaymentController`.
- [x] Policy module, adapters, mock, tests.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 18)
- **Verified:** see the Epic 07 gate ledger ([E07-T06](E07-T06-epic-gate.md)): `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, `npx playwright test --list`. E2E is host only and was not run here.
- **References Consulted:** backend ADR-043 D7, D9, §3; `BookingStorefrontController`, `BookingInstanceController`, `PaymentController`; ADR-017, ADR-023.
- **Blockers/Decisions:** policies P1–P5 decided by user decision 2026-12-03 (ADR-023 §2); R36 was built later the same day (backend ADR-082), adopted by E07-T07.
- **Next:** host e2e of `booking-lifecycle.spec.js` in both apps; user answers on P1–P5.

### 2026-12-03 (Session 2, autopilot run 19)
- **Verified:** PASSED on host e2e at 70d60ce (orchestrator, 2026-12-03): buyer-web 112/112, lint clean. The Docker image build, the nginx start and the TLS-proxy check stay host-only.
- **Decisions:** policies P1–P5 decided by user decision 2026-12-03 (16a: "Booking policies ALL APPROVED as the defaults"); see [ADR-023](../../adr/023-booking-buyer-lifecycle.md) §2.
