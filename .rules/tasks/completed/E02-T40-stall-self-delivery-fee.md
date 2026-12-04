# E02-T40 A Stall's Self-Delivery Fee in Cart, Checkout and Order

## Metadata
- **Owner:** not assigned and autopilot (Claude)
- **Branch:** sandbox/main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-032](../../adr/032-stall-self-delivery-fee.md) D1–D5; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §6 item 8; ADR-001 D5 (the backend owns totals); ADR-006
- **Backend Contracts:** backend ADR-093 and `/contracts/market-notes/STORE-NOTE-2026-12-04-stall-self-delivery-fee.md` (store E07-T32, built, merged at store `4a4e9e09`). No open MARKET-REQ.
- **Prerequisites:** E02-T06 (checkout), E02-T10 (orders), E11 (cart totals): approved
- **Status:** approved (autopilot, 2026-12-04)

## Objective
Show the stall's flat self-delivery fee ("Phí giao hàng", "Miễn phí" at 0) in both apps: next to "Giao tận nơi" once chosen, in the checkout summary, as its own cart totals row, and on the order detail when above 0. The total is the server's. A fee or total the buyer has not seen stops checkout once and re-reads the cart. Excludes: the fee on the stall profile or listing card; staff screens.

## Acceptance Criteria
- [x] `toCart` reads `fulfillment.fee`, `toTotals` reads `shipping`, `toOrder` reads `shippingTotal` (carts, orders unit tests).
- [x] Cart row, checkout hint and summary, order row: unit tests in `packages/ui` (Cart, Checkout, Orders) show the fee, "Miễn phí", and no row for pickup.
- [x] `placeOrder` stops on an unseen fee or a moved prepared total, before completion (checkout.test.js; both apps' Checkout.test.jsx).
- [x] Mocks send the new fields (dessert stall 10.000 đ; others free).
- [x] Phone-width e2e spec for both apps written (`delivery-fee.spec.js`); listed, not run.
- [x] Lint, deps check, touched vitest files, build.
- [x] No secrets or personal data added.

## Implementation Steps
- [x] Read the store note and the cart, checkout, order code.
- [x] Hypothesis: the fee is only known after the PUT, so a first delivery pick at a feeing stall needs one confirmation.
- [x] Implement shared logic, UI, both pages, mocks.
- [x] Run the scoped gates.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, autopilot run 31)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (shared-logic carts, checkout, orders; ui Cart, Checkout, Orders; both apps' Cart, Checkout, Orders pages): all passed, with the new tests; `npx playwright test --list e2e/delivery-fee.spec.js` lists 2 (web) and 1 (Mini App). Full suite: not run (scoped per testing plan). E2E is host only: `delivery-fee.spec.js` in both apps has not run.
- **References Consulted:** the store note; ADR-001 D5, ADR-006; SAD §6.
- **Changes:** `carts.js`, `orders.js`, `checkout.js` (`shown`, `TotalChanged`); `Cart.jsx`, `Checkout.jsx`, `Orders.jsx`, `_orders.scss`; both `CheckoutPage.jsx`; mocks `carts.mock.js`, `orders.mock.js`; unit tests; both `e2e/delivery-fee.spec.js`; ADR-032, INDEX, QUICK-REFERENCE, SAD §6.
- **Blockers/Decisions:** ASSUMPTION (ADR-032 D3): a first delivery pick at a stall with a fee asks for one extra "Đặt hàng" tap, since the fee is unknown until the mode is saved. ASSUMPTION: with wallet credit applied the prepared total is not compared (it is net and the hold may move); the fee check at the `PUT` still applies. Host e2e pending.
- **Next:** orchestrator host gate (scoped: the two `delivery-fee.spec.js` files).
