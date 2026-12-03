# E09-T02 Returns section on the order detail

## Metadata
- **Owner:** not assigned and autopilot agent (run 24)
- **Branch:** sandbox/main
- **Parent Epic:** [09-order-returns.md](../09-order-returns.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-029](../../adr/029-order-returns.md) D1–D5, D7; Storefront SAD §4 J7
- **Backend Contracts:** built store routes (backend note `2026-12-04-order-returns-routes.md`); no MARKET-REQ
- **Prerequisites:** none open
- **Status:** approved (autopilot, 2026-12-04)

## Objective
`OrderReturns` in `packages/ui` (+ `_returns.scss`, the `package-variant-closed` icon) wired into both `OrderDetailPage`s: request form, list with status and refund, cancel behind a confirm dialog, window explained (never computed).

## Acceptance Criteria
- [x] Request, list, cancel, closed-window and inspected states work in both apps at the page level (`OrderReturns.test.jsx` ×2, 4 tests each, with an axe check); a not-completed order shows no section and reads no returns.
- [x] Lint, check:deps, the touched vitest files and the build pass (ledger).
- [x] No secrets, price or unmasked personal data in code, bundles, logs or storage (ADR-029 D7).

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 24)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; vitest (`--maxWorkers=2`) `OrderReturns.test.jsx` 4/4 in each app; Orders, OrderChat, SurveyAnswer, Checkout and OrderPayment page tests pass (95 total); `yarn build` OK; `npx playwright test --list` lists the new specs; e2e skipped: host only; full suite: not run (scoped per testing plan).
- **References Consulted:** ADR-029, backend `OrderReturnController`, `OrderReturnService`, `OrderReturnView`, `ReturnRequestBody`.
- **Changes:** `packages/ui/src/components/Returns.jsx`, `styles/_returns.scss`, `index.js`, `packages/styles/src/icons.scss`, both `OrderDetailPage.jsx`, both `OrderReturns.test.jsx`.
- **Blockers/Decisions:** ASSUMPTIONs are recorded in ADR-029 (D1, D3, D4, D6).
- **Next:** none.
