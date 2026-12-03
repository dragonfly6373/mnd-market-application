# Plan: Order Returns

## 1. Scope & References
- **Owner:** not assigned and autopilot agent (run 24)
- **Parent Roadmap/Epic:** [tasks/README.md](../tasks/README.md); [Epic 09](../tasks/completed/09-order-returns.md)
- **Objective:** a buyer asks to return delivered goods, sees the returns of an order with status and refunded amount, and cancels a return nobody has inspected, in both apps.
- **Boundaries:** `packages/shared-logic` (orders), `packages/ui`, `apps/buyer-web`, `apps/buyer-zalo-app`. No staff UI, no wallet credit.
- **Specs:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J7 (orders); backend note `2026-12-04-order-returns-routes.md`
- **ADRs:** [ADR-029](../adr/029-order-returns.md)
- **Backend Dependencies:** built routes only (no MARKET-REQ). Store run 34 adds refusal `reason` codes (copy reads them when present).

## 2. Dependency Graph & Critical Path
T01 (shared-logic, mock) → T02 (UI, both apps) → T03 (refusal copy, shares T01's `returnProblem`) → T04 (e2e). T01 and T03 land in shared-logic first; the UI reads their results.

## 3. Work Breakdown Structure
- [x] E09-T01: returns reads, request and cancel in shared-logic, plus the contract-following mock.
- [x] E09-T02: `OrderReturns` component and the section in both order detail pages.
- [x] E09-T03: Vietnamese refusal copy for every reason the backend defines.
- [x] E09-T04: stubbed e2e (strict) in both apps; PASSED on host e2e at 779c793 (orchestrator, 2026-12-04).

## 4. Phase Verification Gates
- **Entry:** ADR-029 approved. **Exit:** lint, check:deps, the changed vitest files, build, `npx playwright test --list`; e2e run on the host only.

## 5. Decisions & Progress
- 2026-12-04: created and executed by autopilot run 24.
