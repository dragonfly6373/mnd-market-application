# Plan: Wallet Credit

## 1. Scope & References
- **Owner:** not assigned and autopilot agent (run 27)
- **Parent Roadmap/Epic:** [tasks/README.md](../tasks/README.md); [Epic 11](../tasks/completed/11-wallet-credit.md)
- **Objective:** a signed-in buyer applies wallet credit to a stall cart, sees the remaining payable total, and places a fully covered order without a payment provider.
- **Boundaries:** `packages/shared-logic`, `packages/ui`, both buyer apps. Excludes top-up, history, account-page entry.
- **Specs:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §7.1
- **ADRs:** [ADR-031](../adr/031-wallet-credit.md)
- **Backend Dependencies:** built cart credit routes (backend note `2026-12-04-cart-wallet-credit.md`); balance route and provider-free placement by store run 37 (provisional here).

## 2. Dependency Graph & Critical Path
T01 (credit control, totals, refusals) → T02 (balance beside the control, caps the suggestion) → T03 (full-credit placement) → T04 (stubbed e2e). T03 needs store run 37's provider-free shape: built provisionally, aligned by the next run.

## 3. Work Breakdown Structure
- [x] E11-T01: wallet credit on cart and checkout
- [x] E11-T02: balance display
- [x] E11-T03: full-credit checkout
- [x] E11-T04: stubbed e2e

## 4. Phase Verification Gates
- **Entry:** user decision 2026-12-03 (Q10).
- **Exit:** scoped vitest, lint, check:deps, build, `playwright test --list`; the host runs the e2e and the full gate when the epic closes.

## 5. Decisions & Progress
- 2026-12-03: created by autopilot run 27.
- 2026-12-03: all four tasks done and the epic closed by autopilot run 27 (full vitest suite passed; host e2e of wallet.spec.js pending).
