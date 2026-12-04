# E13-T05 B2 wallet hold countdown

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** none
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D5 (amends ADR-031 §2)
- **Backend Contracts:** `MARKET-REQ-2026-12-04-wallet-hold-expiry` (R45): `heldUntil` on `GET /me/wallet` (sent 2026-12-04, no backend outcome yet)
- **Prerequisites:** the store accepts and builds the request; parked, **waiting on store**
- **Status:** blocked (backlog)

## Objective
Where the wallet shows the held amount, "Số tiền đang giữ sẽ được trả lại sau mm:ss" counts down to `heldUntil`; at zero the wallet is re-read. Both apps.

## Acceptance Criteria
- [ ] Countdown in unit tests with a fake clock
- [ ] Nothing shown when `heldAmount` is 0 or `heldUntil` is null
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
- **Blockers/Decisions:** Mock field added only after the store builds it.
- **Next:** when the store answers the request, activate this brief.
