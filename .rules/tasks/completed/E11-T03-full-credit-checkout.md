# E11-T03 Full-Credit Checkout

## Metadata
- **Owner:** not assigned and autopilot agent (run 27)
- **Branch:** sandbox/main
- **Parent Epic:** [11-wallet-credit.md](../11-wallet-credit.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-031](../../adr/031-wallet-credit.md); Storefront SAD §7.1
- **Backend Contracts:** backend note `2026-12-04-cart-wallet-credit.md`; store run 37 note (PROVISIONAL, ADR-031 §3)
- **Prerequisites:** none open (user decision 2026-12-03 (Q10))
- **Status:** approved (autopilot, 2026-12-03, run 27)

## Objective
ADR-031 D8: net total 0 with credit hides the payment step and places the order without a provider (PROVISIONAL shape), in shared-logic `placeOrder`, `CheckoutForm`, the mock and both pages.

## Acceptance Criteria
- [x] A fully covered cart places an order with no provider; a partly covered cart keeps the step.
- [x] Both apps.
- [x] Lint, check:deps, the touched vitest files and the build pass; full suite: not run (scoped per testing plan).
- [x] No secrets or personal data stored or logged.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, run 27)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; `playwright test --list`: 0 (E11-T04). Full suite: not run (scoped per testing plan). vitest (`--maxWorkers=2`): `wallet.test.js` (15), `Checkout.test.jsx` (ui), `Payment.test.jsx`, orders suite, `Checkout.test.jsx` of both apps (18 in total).
- **References Consulted:** store-api `CartCheckoutService` (still refuses `providerMissing` and `noPayableBalance`), backend ADR-089 (D3..D6 empty); store run 37 note not present yet.
- **Changes:** `placeOrder`/`prepare` without a provider, `toCheckoutDetails({fullCredit})`, `CheckoutForm` `fullCredit`, `PaymentView.WALLET` and its status copy, mock provider-free path (prepare `{}`, no session, complete `{}`, paid order), both pages.
- **Blockers/Decisions:** PROVISIONAL (align with store run 37): the request and answer shapes of the provider-free placement and the paid-order read (no provider id, captured state). ASSUMPTION (needs user confirmation): the copy 'Đặt hàng bằng số dư ví' and 'Đã thanh toán bằng số dư ví'.
- **Next:** E11-T04.
