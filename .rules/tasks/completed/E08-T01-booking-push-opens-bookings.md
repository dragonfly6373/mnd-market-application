# E08-T01 A Booking Push Opens the Bookings List

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [08-multi-stall-chat-notifications.md](../08-multi-stall-chat-notifications.md); master index [`tasks/README.md`](../README.md)
- **Specs & ADRs:** [ADR-025](../../adr/025-multi-stall-chat-notifications.md) D1; [ADR-024](../../adr/024-built-booking-lifecycle-contract.md); [ADR-023](../../adr/023-booking-buyer-lifecycle.md) D7
- **Backend Contracts:** backend ADR-082 D8 (push events `booking_reminder`, `booking_waitlist_open`, path `/bookings`); backend ADR-050
- **Prerequisites:** E02-T12, E02-T35 (web push), E07-T07
- **Status:** approved (autopilot, 2026-12-03)

## Objective
`apps/buyer-web/public/sw.js` shows a booking message and opens `/bookings` on a tap. Exclusions: the Mini App (no Web Push), any new message type.

## Acceptance Criteria
- [x] A payload with `data.path: "/bookings"` shows the sent text, tags by event, and a tap navigates to `/bookings` (unit test).
- [x] Any other path still falls back to `/orders`; no personal data is shown.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`.

## Implementation Steps
- [x] Read backend `WebPushTemplates`; extend the path allow-list; test.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 19)
- **Verified:** see the final gate results of run 19 in the commit; the real push on a device is host-only (needs a browser and a VAPID key).
- **Changes:** `public/sw.js`, `src/platform/service-worker.test.js`.
- **Next:** none; T02..T05 wait for the user's answers.
- **Host e2e (2026-12-03, run 20):** PASSED on host e2e at 786a764 (orchestrator, 2026-12-03); gate numbers as in the E07-T07 ledger.
