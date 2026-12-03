# E11-T01 Wallet Credit on Cart and Checkout

## Metadata
- **Owner:** not assigned and autopilot agent (run 27)
- **Branch:** sandbox/main
- **Parent Epic:** [11-wallet-credit.md](11-wallet-credit.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-031](../../adr/031-wallet-credit.md); Storefront SAD §7.1
- **Backend Contracts:** backend note `2026-12-04-cart-wallet-credit.md`; backend ADR-089 (store run 37), aligned in run 28 (ADR-031 §6)
- **Prerequisites:** none open (user decision 2026-12-03 (Q10))
- **Status:** approved (autopilot, 2026-12-03, run 27)

## Objective
ADR-031 D1–D3, D5, D6, D10: `wallet/wallet.js` (apply, remove, refusal copy, hook), `creditTotal` in `toTotals`, mock routes, a `WalletCredit` component and its place in both checkout pages, `CheckoutProblem.WALLET_UNAVAILABLE`. Excludes balance and full-credit placement.

## Acceptance Criteria
- [x] Apply and remove update the totals; every 409 reason has Vietnamese copy; a guest sees no control.
- [x] A 409 `walletCreditUnavailable` at prepare or complete shows the re-apply guidance and re-reads the cart.
- [x] Both apps, phone width.
- [x] Lint, check:deps, the touched vitest files and the build pass; full suite: not run (scoped per testing plan).
- [x] No secrets or personal data stored or logged.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, run 27)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; `npx playwright test --list`: 0 tests (no specs yet, E11-T04). Full suite: not run (scoped per testing plan). vitest (`--maxWorkers=2`): `wallet/wallet.test.js` (9), `WalletCredit.test.jsx` (3), `carts.test.js` (24), checkout, promotions and mocks suites, `Checkout.test.jsx` of both apps (15).
- **References Consulted:** backend note `2026-12-04-cart-wallet-credit.md`; store-api `CartController`, `CartCheckoutService`, `CartTotalsResponse`; ADR-031, ADR-021 (pattern).
- **Changes:** `wallet/wallet.js` (+test), `creditTotal` in `toTotals`, `CheckoutProblem.WALLET_UNAVAILABLE`, `placeOrder` stops after a reset that dropped the credit, mock routes and `walletBalance` option, `WalletCredit` (+test), both checkout pages and tests.
- **Blockers/Decisions:** ASSUMPTION (needs user confirmation): suggested amount (ADR-031 D4). A stale-attempt reset also removes the credit line (backend), so placement stops with the re-apply guidance.
- **Next:** E11-T02.

### 2026-12-03 (run 28)
- Aligned with backend ADR-089 (store run 37); see [E11-T03](E11-T03-full-credit-checkout.md) and ADR-031 §6. Host gate: pending.
