# E13-T03 A3 return-window countdown

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** none
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D3 (amends ADR-029 §2, D2)
- **Backend Contracts:** `MARKET-REQ-2026-12-04-order-return-window-end` (R43): `deliveredAt`, `returnWindowEndsAt` on `GET /me/orders/{orderId}` (sent 2026-12-04, no backend outcome yet)
- **Prerequisites:** the store accepts and builds the request; parked, **waiting on store**
- **Status:** blocked (backlog)

## Objective
On the order page, "Còn N ngày để yêu cầu trả hàng" (hours on the last day) counts down to `returnWindowEndsAt`, the request form is hidden once it passes and the order is re-read; the 7-day sentence of ADR-029 D2 stays when the field is null. Both apps. Exclusion: any client-side window rule.

## Acceptance Criteria
- [ ] Countdown wording and rounding, in unit tests with a fake clock
- [ ] The form hides when the instant passes; a `409 returnWindowClosed` is still worded from `reason`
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
- **Blockers/Decisions:** The mock gains the two fields only after the store builds them (mirroring the built contract).
- **Next:** when the store answers the request, activate this brief.
