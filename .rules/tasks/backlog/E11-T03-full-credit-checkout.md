# E11-T03 Full-Credit Checkout

## Metadata
- **Owner:** not assigned and autopilot agent (run 27)
- **Branch:** sandbox/main
- **Parent Epic:** [11-wallet-credit.md](../11-wallet-credit.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-031](../../adr/031-wallet-credit.md); Storefront SAD §7.1
- **Backend Contracts:** backend note `2026-12-04-cart-wallet-credit.md`; store run 37 note (PROVISIONAL, ADR-031 §3)
- **Prerequisites:** none open (user decision 2026-12-03 (Q10))
- **Status:** backlog

## Objective
ADR-031 D8: net total 0 with credit hides the payment step and places the order without a provider (PROVISIONAL shape), in shared-logic `placeOrder`, `CheckoutForm`, the mock and both pages.

## Acceptance Criteria
- [ ] A fully covered cart places an order with no provider; a partly covered cart keeps the step.
- [ ] Both apps.
- [ ] Lint, check:deps, the touched vitest files and the build pass; full suite: not run (scoped per testing plan).
- [ ] No secrets or personal data stored or logged.

## Session Notes & Progress Ledger
