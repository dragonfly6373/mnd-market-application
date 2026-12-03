# E11-T01 Wallet Credit on Cart and Checkout

## Metadata
- **Owner:** not assigned and autopilot agent (run 27)
- **Branch:** sandbox/main
- **Parent Epic:** [11-wallet-credit.md](../11-wallet-credit.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-031](../../adr/031-wallet-credit.md); Storefront SAD §7.1
- **Backend Contracts:** backend note `2026-12-04-cart-wallet-credit.md`; store run 37 note (PROVISIONAL, ADR-031 §3)
- **Prerequisites:** none open (user decision 2026-12-03 (Q10))
- **Status:** backlog

## Objective
ADR-031 D1–D3, D5, D6, D10: `wallet/wallet.js` (apply, remove, refusal copy, hook), `creditTotal` in `toTotals`, mock routes, a `WalletCredit` component and its place in both checkout pages, `CheckoutProblem.WALLET_UNAVAILABLE`. Excludes balance and full-credit placement.

## Acceptance Criteria
- [ ] Apply and remove update the totals; every 409 reason has Vietnamese copy; a guest sees no control.
- [ ] A 409 `walletCreditUnavailable` at prepare or complete shows the re-apply guidance and re-reads the cart.
- [ ] Both apps, phone width.
- [ ] Lint, check:deps, the touched vitest files and the build pass; full suite: not run (scoped per testing plan).
- [ ] No secrets or personal data stored or logged.

## Session Notes & Progress Ledger
