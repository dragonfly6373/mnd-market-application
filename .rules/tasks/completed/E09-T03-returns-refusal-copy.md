# E09-T03 Refusal copy for return refusals

## Metadata
- **Owner:** not assigned and autopilot agent (run 24)
- **Branch:** sandbox/main
- **Parent Epic:** [09-order-returns.md](../09-order-returns.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-029](../../adr/029-order-returns.md) D6; Storefront SAD §4 J7
- **Backend Contracts:** built store routes (backend note `2026-12-04-order-returns-routes.md`); no MARKET-REQ
- **Prerequisites:** none open
- **Status:** approved (autopilot, 2026-12-04)

## Objective
Vietnamese words for every refusal the backend defines (`notFulfilled`, `windowClosed`, `quantityExceeded`, `notCancelable`, `noLines`, `lineInvalid`, `quantityInvalid`, the note aliases `return*`), by `reason` first and then the status; a `409` without a reason is generic and PROVISIONAL.

## Acceptance Criteria
- [x] `returnProblem` maps each reason and each status (unit test), and `PROBLEMS` in `Returns.jsx` words each key; the page tests show the window-closed copy.
- [x] Lint, check:deps, the touched vitest files and the build pass (ledger).
- [x] No secrets, price or unmasked personal data in code, bundles, logs or storage (ADR-029 D7).

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 24)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; vitest (`--maxWorkers=2`) covered by `returns.test.js` (`returnProblem`) and `OrderReturns.test.jsx`; `yarn build` OK; `npx playwright test --list` lists the new specs; e2e skipped: host only; full suite: not run (scoped per testing plan).
- **References Consulted:** ADR-029, backend `OrderReturnController`, `OrderReturnService`, `OrderReturnView`, `ReturnRequestBody`.
- **Changes:** `returns.js` (`returnProblem`), `Returns.jsx` (`PROBLEMS`). **Open:** store run 34 had not committed `reason` at this run; the live service only logs the names, so the generic words apply today.
- **Blockers/Decisions:** ASSUMPTIONs are recorded in ADR-029 (D1, D3, D4, D6).
- **Next:** none.
