# E13-T08 C3 QR ticket for a booking

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** none
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D8 (amends ADR-023 §3)
- **Backend Contracts:** `MARKET-REQ-2026-12-04-booking-ticket-token` (R47): `MyBooking.ticket {token, expiresAt}` (sent 2026-12-04, no backend outcome yet)
- **Prerequisites:** the store accepts and builds the request; parked, **waiting on store**
- **Status:** blocked (backlog)

## Objective
A confirmed booking on "Lịch đặt của tôi" offers "Xem vé", which shows the token as a QR code (existing `QrCode`, no new dependency) with the slot time and party size; no ticket for a canceled booking. Both apps. Exclusion: the staff scan and check-in view (`mnd-admin-webapp`).

## Acceptance Criteria
- [ ] Ticket shown only while `ticket` is present; the token is never logged or stored beyond the query cache
- [ ] Brightness/contrast: dark on light as the payment QR
- [ ] Both apps, phone width, axe (stubbed spec)
- [ ] Required lint, check:deps, scoped vitest, build and `playwright test --list` gates
- [ ] No secrets or unmasked personal data in code, bundles, logs or storage

## Implementation Steps
- [ ] Read the store's answer and the built contract (RULES §3); do not build before it exists
- [ ] Add the fields to the mock only as built, then the shared-logic read, the UI and both apps
- [ ] Run the gates and update ADR-035 status, the SAD and the inventory

## Session Notes & Progress Ledger
### 2026-12-04 (Session 0, run 37)
- **Verified:** store code read (`mnd-store-api` `sandbox/main`): the contract above does not exist yet.
- **Blockers/Decisions:** Cross-module follow-up: staff check-in view in `mnd-admin-webapp`.
- **Next:** when the store answers the request, activate this brief.
