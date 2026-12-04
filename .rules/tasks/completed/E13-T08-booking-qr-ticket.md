# E13-T08 C3 QR ticket for a booking

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D8 (amends ADR-023 §3)
- **Backend Contracts:** `MARKET-REQ-2026-12-04-booking-ticket-token` (R47): `MyBooking.ticket {token, expiresAt}` (built by the store, answer `STORE-ANSWER-2026-12-04-*`, run 50)
- **Prerequisites:** the store answer is built (see Backend Contracts); done
- **Status:** approved (autopilot, 2026-12-04, run 38)

## Objective
A confirmed booking on "Lịch đặt của tôi" offers "Xem vé", which shows the token as a QR code (existing `QrCode`, no new dependency) with the slot time and party size; no ticket for a canceled booking. Both apps. Exclusion: the staff scan and check-in view (`mnd-admin-webapp`).

## Acceptance Criteria
- [x] Ticket shown only while `ticket` is present; the token is never logged or stored beyond the query cache
- [x] Brightness/contrast: dark on light as the payment QR
- [x] Both apps, phone width, axe (stubbed spec)
- [x] Required lint, check:deps, scoped vitest, build and `playwright test --list` gates
- [x] No secrets or unmasked personal data in code, bundles, logs or storage

## Implementation Steps
- [x] Read the store's answer and the built contract (RULES §3); do not build before it exists
- [x] Add the fields to the mock only as built, then the shared-logic read, the UI and both apps
- [x] Run the gates and update ADR-035 status, the SAD and the inventory

## Session Notes & Progress Ledger
### 2026-12-04 (Session 0, run 37)
- **Verified:** store code read (`mnd-store-api` `sandbox/main`): the contract above does not exist yet.
- **Blockers/Decisions:** Cross-module follow-up: staff check-in view in `mnd-admin-webapp`.
- **Next:** when the store answers the request, activate this brief.

### 2026-12-04 (Session 1, run 38)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`) 289 passed (32 files: all UI components, shared-logic booking, `Bookings` and `BookingLifecycle` of both apps); `playwright test --list` bookings.spec.js 4 (web), 1 (Mini App). e2e not run (host only). Full suite: not run (scoped per testing plan).
- **References Consulted:** `STORE-ANSWER-2026-12-04-booking-ticket-token.md` (R47), ADR-035 D8.
- **Changes:** `toBookingTicket`, `isTicketLive`, `toMyBooking.ticket`; UI `BookingTicket` ("Xem vé" / "Ẩn vé", existing `QrCode` from `uqr`, slot time and party size, no token text; hidden when `ticket` is null, expired or the booking is not confirmed); mock tickets (stable per booking, new after a reschedule, null after a cancel); e2e extended in both apps.
- **Blockers/Decisions:** no new dependency (the `QrCode` of the payment screen is reused). CONFIRMED by user decision 2026-12-04: token stored in clear on the store, the same QR on every device; no first name on the staff read. Cross-module (record only): the staff scan and check-in view uses store `POST /stores/{storeId}/bookings/tickets/resolve` (mnd-admin-webapp, later). The cache is replaced by a reschedule/cancel response through the existing booking invalidation.
- **Next:** host e2e.
