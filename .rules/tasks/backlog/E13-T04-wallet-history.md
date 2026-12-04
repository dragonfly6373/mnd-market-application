# E13-T04 B1 wallet history

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** none
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D4 (amends ADR-031 §2)
- **Backend Contracts:** `MARKET-REQ-2026-12-04-wallet-transaction-history` (R44): `GET /me/wallet/transactions` (sent 2026-12-04, no backend outcome yet)
- **Prerequisites:** the store accepts and builds the request; parked, **waiting on store**
- **Status:** blocked (backlog)

## Objective
A read-only list of wallet movements on the wallet screen (opened from the account row of E12-T02): type in Vietnamese, signed amount, date, related order link, "Xem thêm" paging. No top-up, no withdrawal. Both apps.

## Acceptance Criteria
- [ ] Loading, empty, error and signed-out states
- [ ] Unknown `type` shown as "Giao dịch ví"
- [ ] Both apps, phone width, axe (stubbed spec); nothing persisted or logged
- [ ] Required lint, check:deps, scoped vitest, build and `playwright test --list` gates
- [ ] No secrets or unmasked personal data in code, bundles, logs or storage

## Implementation Steps
- [ ] Read the store's answer and the built contract (RULES §3); do not build before it exists
- [ ] Add the fields to the mock only as built, then the shared-logic read, the UI and both apps
- [ ] Run the gates and update ADR-035 status, the SAD and the inventory

## Session Notes & Progress Ledger
### 2026-12-04 (Session 0, run 37)
- **Verified:** store code read (`mnd-store-api` `sandbox/main`): the contract above does not exist yet.
- **Blockers/Decisions:** Wording of each `type` is decided when the store fixes the list.
- **Next:** when the store answers the request, activate this brief.
