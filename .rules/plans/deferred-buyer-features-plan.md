# Plan: Deferred Buyer Features

## 1. Scope & References
- **Owner:** not assigned and autopilot agent (run 37)
- **Parent Roadmap/Epic:** [tasks/README.md](../tasks/README.md); [Epic 13](../tasks/completed/13-deferred-buyer-features.md)
- **Objective:** order list returns, wallet history and hold countdown, booking waitlist hold, group size and QR tickets.
- **Boundaries:** `packages/shared-logic`, `packages/ui`, `apps/buyer-web`, `apps/buyer-zalo-app`. The staff check-in view is `mnd-admin-webapp`.
- **Specs:** [Storefront SAD](../specs/02-1_SAD_Storefront.md)
- **ADRs:** [ADR-035](../adr/035-deferred-buyer-features.md) (amends ADR-029, ADR-031, ADR-023)
- **Backend Dependencies:** built routes for T01, T07; open `MARKET-REQ-2026-12-04-…` files for T03 (R43), T04 (R44), T05 (R45), T06 (R46), T08 (R47).

## 2. Dependency Graph & Critical Path
T01 and T07 depend on nothing external (done). T03 to T06 and T08 each depend on one external store request; they are independent of each other, so the store may build them in any order. T04 and T05 share the wallet screen. T06 also depends on the user's answer to Q1.

## 3. Work Breakdown Structure
- [x] E13-T01: return in the order list.
- [x] E13-T02: per-line notes (already delivered by E12-T01).
- [x] E13-T03: return-window countdown (R43).
- [x] E13-T04: wallet history (R44).
- [x] E13-T05: wallet hold countdown (R45).
- [x] E13-T06: first-in-line hold (R46, Q1).
- [x] E13-T07: group size on a waitlist.
- [x] E13-T08: QR ticket (R47).

## 4. Phase Verification Gates
- **Entry Criteria:** ADR-035 approved; per parked task, the store request accepted and built.
- **Exit Criteria:** scoped vitest, lint, check:deps, build, `playwright test --list`; full suite when the epic closes; host e2e.

## 5. Decisions & Progress
- 2026-12-04: plan created; progress is kept in the epic.
