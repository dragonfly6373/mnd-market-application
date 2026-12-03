# E11-T02 Wallet Balance

## Metadata
- **Owner:** not assigned and autopilot agent (run 27)
- **Branch:** sandbox/main
- **Parent Epic:** [11-wallet-credit.md](../11-wallet-credit.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-031](../../adr/031-wallet-credit.md); Storefront SAD §7.1
- **Backend Contracts:** backend note `2026-12-04-cart-wallet-credit.md`; store run 37 note (PROVISIONAL, ADR-031 §3)
- **Prerequisites:** none open (user decision 2026-12-03 (Q10))
- **Status:** backlog

## Objective
ADR-031 D4, D7: `useWalletBalance` over the PROVISIONAL `GET /me/wallet`, mock, balance line in `WalletCredit`, suggested amount.

## Acceptance Criteria
- [ ] The balance shows and caps the suggested amount; a failed read hides it and keeps the control.
- [ ] Both apps.
- [ ] Lint, check:deps, the touched vitest files and the build pass; full suite: not run (scoped per testing plan).
- [ ] No secrets or personal data stored or logged.

## Session Notes & Progress Ledger
