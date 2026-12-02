# E05-T06 Epic gate (partial)

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [05-booking.md](../05-booking.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-017](../../adr/017-booking-client.md), [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D5, D6; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J11, §10
- **Backend Contracts:** R32, R33 built and read; R30 parked for a user decision; R31 (E07-T25) authorized, not built; R34 sent
- **Prerequisites:** E05-T01, T03, T04, T05 approved
- **Status:** approved (autopilot, 2026-12-02; partial gate)

## Objective
Record the state of Epic 05 at the end of run 10: what is built, what stays provisional, what blocks the close. The epic is **not archived**.

## Acceptance Criteria
- [x] SAD J11 and the contracts row say what is built and what is provisional.
- [x] Every request of the epic is in the README with its outcome: R30 parked, R31 not built, R32 built, R33 built in part, R34 sent.
- [x] The brief ledgers list each unconfirmed host e2e.
- [ ] R30 answered (a user decision), E05-T02 built, R31 built and the provisional adapters and mock replaced (**open: blocks the archive**).
- [x] Host e2e of E05-T03, T04, T05 confirmed by the orchestrator (host e2e passed at 5a6c4bd (orchestrator, 2026-12-02)).

## Implementation Steps
- [x] Update the SAD and the README; list the open items.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 10)
- **Verified:** no code change; the gates of E05-T04 hold (lint, deps, vitest 77 files / 779 tests, build, `playwright test --list` web 90, Zalo 37).
- **Blockers/Decisions:** open for the epic to close: (1) R30, a user decision on whether a stall sells slots and how a listing variant names its resource; E05-T02 (the picker) stays blocked on it; (2) R31 / backend E07-T25, then the provisional `booking` adapter on the cart read and the cart and order mocks are checked against the real shape; (3) R34 answered; (4) the host e2e of `bookings.spec.js` and `cart-booking.spec.js` in both apps. Until E05-T02 exists the cart mock is the only way to hold a slot, so the booking line and prepaid checkout are exercised only on the mock and in the unit and page tests.
- **Next:** wait for the user's decision on R30; then E05-T02.
