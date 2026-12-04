# E13-T06 C1 first-in-line waitlist hold

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** none
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D6 (amends ADR-023 P4, §3); Q1 (hold duration) open
- **Backend Contracts:** `MARKET-REQ-2026-12-04-waitlist-first-in-line-hold` (R46): offer, hold, claim route, reasons (sent 2026-12-04, no backend outcome yet)
- **Prerequisites:** the store accepts and builds the request; parked, **waiting on store**
- **Status:** blocked (backlog)

## Objective
An `OFFERED` entry shows "Có chỗ rồi", a countdown to `holdExpiresAt` and a "Đặt ngay" action that claims the hold and goes to the cart; an expired entry is explained. P4 option A copy stays for `NOTIFIED`. Both apps.

## Acceptance Criteria
- [ ] Countdown, claim, `waitlistOfferExpired` and `waitlistNotOffered` wording
- [ ] The duration is the store's `holdExpiresAt`; no value in code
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
- **Blockers/Decisions:** Blocked on R46 and on the user's answer to Q1.
- **Next:** when the store answers the request, activate this brief.
