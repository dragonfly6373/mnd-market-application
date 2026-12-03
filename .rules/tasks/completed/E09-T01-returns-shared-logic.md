# E09-T01 Order returns in shared-logic and the mock

## Metadata
- **Owner:** not assigned and autopilot agent (run 24)
- **Branch:** sandbox/main
- **Parent Epic:** [09-order-returns.md](../09-order-returns.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-029](../../adr/029-order-returns.md) D1–D8; Storefront SAD §4 J7
- **Backend Contracts:** built store routes (backend note `2026-12-04-order-returns-routes.md`); no MARKET-REQ
- **Prerequisites:** none open
- **Status:** approved (autopilot, 2026-12-04)

## Objective
`packages/shared-logic/src/orders/returns.js` (readers, `fetchOrderReturns`, `requestReturn`, `cancelReturn`, `returnableLines`, `returnProblem`, `useOrderReturns`) and `mocks/returns.mock.js`, exported from the package. Excludes UI.

## Acceptance Criteria
- [x] Readers, request validation, cancel, returnable-line arithmetic and the mock routes behave as the built contract (`returns.test.js`, 12 tests).
- [x] Lint, check:deps, the touched vitest files and the build pass (ledger).
- [x] No secrets, price or unmasked personal data in code, bundles, logs or storage (ADR-029 D7).

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 24)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; vitest (`--maxWorkers=2`) `packages/shared-logic/src/orders/returns.test.js` 12/12; orders, mocks and api-client suites pass (148 with the page tests); `yarn build` OK; `npx playwright test --list` lists the new specs; e2e skipped: host only; full suite: not run (scoped per testing plan).
- **References Consulted:** ADR-029, backend `OrderReturnController`, `OrderReturnService`, `OrderReturnView`, `ReturnRequestBody`.
- **Changes:** `orders/returns.js`, `orders/returns.test.js`, `mocks/returns.mock.js`, `mocks/index.js`, `index.js`.
- **Blockers/Decisions:** ASSUMPTIONs are recorded in ADR-029 (D1, D3, D4, D6).
- **Next:** none.
