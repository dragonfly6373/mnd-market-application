# E02-T23 Align the Cart With the Built Cart Read (Backend E07-T21)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (local only, no remote push)
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-005](../../adr/005-cart-client-contract.md) (cart client contract); [ADR-006](../../adr/006-checkout-client-flow.md) D3 (payment methods and their fallback); [ADR-011](../../adr/011-offered-payment-methods-only.md) D1, D2 (approved 2026-11-27, written in this task); [SAD](../../specs/02-1_SAD_Storefront.md) §4 J4, J5, §5.4, §6, §9
- **Backend Contracts:** built and approved: backend **E07-T21** ([brief](../../backend-api/tasks/completed/E07-T21-cart-read-lines-totals.md), approved 2026-11-24, backend commit `a77c013`): `GET /carts/{cartId}`, `GET /carts/current` and `POST /carts/{cartId}/claim` return `CartDetailResponse` with `items`, `totals` and `paymentMethods` ([Cart SAD](../../backend-api/specs/02-5_SAD_Cart_Checkout_Management.md) §14; [backend ADR-056](../../backend-api/adr/056-cart-read-lines-totals.md) D1–D6, the answer to our R10). Also built with it: checkout refuses a provider outside `paymentMethods` with `409` (`providerNotOffered`). Not built, stay provisional: `fulfillment` and `PUT /carts/{cartId}/fulfillment` (E07-T22, ADR-058), the stall narrowing of `paymentMethods` (E07-T19, E07-T22).
- **Prerequisites:** E02-T04 (cart), E02-T06 (checkout): approved
- **Status:** approved (2026-11-27)

## Objective
Our cart code reads `CartDetailResponse` as a **provisional** shape (`carts.js`: "PROVISIONAL (approved, not built)"), and SAD §9 still says "not built", although backend E07-T21 was approved on 2026-11-24. Compare it with the documented contract and fix any drift, in `packages/shared-logic` (and the screens only if a fix needs them):
- `toCart()` and `carts.mock.js` against Cart SAD §14: `items` (`title`, `productTitle`, `variantTitle`, `thumbnail`, `quantity`, `unitPrice`, `subtotal`, `currencyCode`; order by creation), `totals` (`merchandiseSubtotal`, `total`, `totalsComplete`, `incompleteReasons`), `paymentMethods` (`[]` for a completed cart), `completedAt`, `fulfillment: null` until E07-T22;
- the three routes that return it (read, current, claim) and their access (guest token or session);
- checkout's payment method choice against the built `409 providerNotOffered`: ADR-006 D3 falls back to `cod` and `vietqr_direct` while the read gives none. With the read built, the fallback could offer a method that checkout now refuses. Decide whether it still applies, and propose an ADR change if it does not;
- the code headers, SAD §5.4 and §9, and `tasks/README.md` (R10 "built").

The source of truth is the backend's documentation. Where it is silent or may differ from behaviour, write a `MARKET-REQ` clarification (RULES §3) instead of reading the backend source as authority.

**Excluded:** `fulfillment` and the fulfillment route (E07-T22, still provisional); the stall rules (E07-T19); any new screen.

## Acceptance Criteria
- [x] Each field `toCart()` reads matches Cart SAD §14, or the difference is fixed in the client or sent as a clarification; the mock matches the documented example.
- [x] A focused test fails on the drift before each fix and passes after it.
- [x] The payment method fallback (ADR-006 D3) is checked against `409 providerNotOffered`; any change is approved by the user and recorded (ADR or SAD).
- [x] Cart, checkout and payment screens unchanged for the buyer unless a fix requires it; `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and both apps' `test:e2e` pass.
- [x] SAD §5.4, §9 and the code headers say what is built and what stays provisional; no secret or personal data in code, bundles, logs, or storage.

## Implementation Steps
- [x] Read Cart SAD §14, backend ADR-056 D1–D6, the E07-T21 ledger, ADR-005, ADR-006 D3; our `carts.js`, `checkout.js`, `carts.mock.js` and their tests.
- [x] Hypothesis: `toCart()` already matches §14 (it was aligned with ADR-056 in E02-T06); the only drift is the provisional labels and possibly the fallback. Check: a test fed the SAD §14 example reads every field.
- [x] Fix each drift with a failing test first; write a clarification for anything the docs leave open.
- [x] Gates; SAD and README updates.

## Session Notes & Progress Ledger
### 2026-11-27 (staged and activated)
- **Verified:** staged and activated at the user's request ("Yes", 2026-11-27) after E02-T10 closed (commit `d409acd`). Backend E07-T21 is in the backend `tasks/completed/` (approved 2026-11-24, commit `a77c013`); Cart SAD §14 says "implemented and approved 2026-11-24". Prerequisites E02-T04 and E02-T06 are in `tasks/completed/`. Workspace clean on `main` before this brief.
- **References Consulted:** Cart SAD §14; E07-T21 brief header and ledger; our `carts.js` header and `toCart()`; SAD §9 row "Cart read with lines and totals" ("Approved 2026-11-24, not built").
- **Findings:** `toCart()` already reads the §14 names (`productTitle`, `variantTitle`, `thumbnail`, `unitPrice`, `totals.merchandiseSubtotal`, `totals.total`, `totalsComplete`, `incompleteReasons`, `paymentMethods`, `completedAt`). Points to check: `quantity` must be a safe integer (§14 shows a number; BigDecimal elsewhere); `subtotal` per line is not read; the ADR-006 D3 fallback versus `providerNotOffered`.
- **Changes:** this brief; epic and plan lines.
- **Next:** after approval of the startup statement, step 1.

### 2026-11-27 (Session 1, implementation)
- **Decision:** the user approved the startup statement ("Approve"), then chose "only the cart's list" for the payment methods (2026-11-27): no fallback; with no method, a message and a disabled submit. Recorded as [ADR-011](../../adr/011-offered-payment-methods-only.md) (PROPOSED; supersedes ADR-006 D3 in part), awaiting approval with this review.
- **References Consulted:** Cart SAD §14 (and §9, §10 log table, §15); backend ADR-056 D1–D6; backend E07-T21 brief and ledger (the user's 2026-11-24 choice to refuse a provider outside the list); ADR-005, ADR-006 D3, D6, D8; `carts.js`, `checkout.js`, `carts.mock.js`, `mocks/index.js`, `Checkout.jsx`, `CheckoutPage.jsx` and their tests.
- **Findings and fixes (each test failed first):**
  - Hypothesis confirmed: `toCart()` reads every field of the SAD §14 example correctly (new test on the example verbatim passed unchanged).
  - **Quantity:** `toCart()` dropped a line whose quantity was not a JSON integer. §14 shows a number but does not say whether the BigDecimal may arrive as `"2.00"`, as amounts may. Now a whole decimal string is accepted, a fractional one still drops the line (`whole()`, shared with amounts). No clarification written: R19 asks the same format question for the order reads, and the client accepts both forms.
  - **Mock drift:** a read line carried `cartId` (only the mutation response has it); `GET /carts/current` returned the bare `CartResponse` instead of `CartDetailResponse`; checkout refused an unlisted provider with `400 providerId`, where the built backend answers `409`. The read line now has exactly §14's keys, `/carts/current` returns the detail, and checkout answers `409 DOMAIN_CONFLICT` for a provider outside the cart's list (still `400` for a blank one). `createStorefrontMockFetch({ paymentMethods })` sets the list (default `cod`, `vietqr_direct`).
  - **Fallback (ADR-011 D1):** `offeredPaymentMethods` returns the cart's list or `[]`; `DEFAULT_PAYMENT_METHODS` removed (no other user). `CheckoutForm` with no method shows "Gian hàng chưa nhận thanh toán lúc này. Vui lòng quay lại sau." in the "Thanh toán" group and disables "Đặt hàng", styled unavailable (`checkout-form__submit--unavailable`: `--color-border` background, muted text; scoped so other disabled buttons are unchanged).
  - **Refusal (ADR-011 D2):** a codeless `409` whose re-read cart has complete totals but no longer lists the chosen provider is `invalid` on `providerId` ("Gian hàng không còn nhận cách thanh toán này. Chọn cách khác."), without a reset.
  - The line `subtotal` stays unread: the cart shows unit prices and the backend's totals, never a computed amount.
- **Verified:**
  - Focused: `npx vitest run src/carts src/checkout` (shared-logic) 21/21; `npx vitest run src/components/Checkout` (ui) 4/4.
  - `yarn lint` OK; `yarn test` 46 files, 417/417 (411 before; +3 cart, +2 checkout, +1 form); `yarn check:deps` "Dependency direction OK"; `yarn build` OK (buyer-web and Zalo); `yarn test:e2e` buyer-web 64/64 (new: "a cart that offers no payment method says so, and cannot be submitted", phone-360 and desktop, with axe and no horizontal overflow), Zalo 16/16.
  - Browser check at phone width: screenshot `checkout-no-payment.png` (phone-360) shows the message in the payment group and the greyed "Đặt hàng".
  - Bundle: the new copy is in `CheckoutPage-*.js`; no `cart_mock`/`tok_mock` in `apps/buyer-web/dist/assets`.
  - No secret or personal data added; the change logs nothing.
- **Changes:** `packages/shared-logic/src/carts/carts.js` (+test), `checkout/checkout.js` (+test), `index.js`, `mocks/carts.mock.js`, `mocks/index.js`; `packages/ui/src/components/Checkout.jsx` (+test), `styles/_checkout.scss`; `apps/buyer-web/e2e/checkout.spec.js`, `e2e/checks.js`; ADR-011 (new), ADR `INDEX.md` (ADR-011 row, ADR-005 and ADR-006 status, R10 outcome, Last Updated), `QUICK-REFERENCE.md`; SAD §4 J5, §5.4 (carts, checkout, mocks), §7, §9; `tasks/README.md` (R10 row, Last Updated).
- **Blockers/Decisions:** ADR-011 needs the user's approval. Still provisional and out of scope: `fulfillment` and its route (E07-T22), the stall narrowing of `paymentMethods` and the stall rules (E07-T19, E07-T22).
- **Next:** user review of E02-T23 and ADR-011.

### 2026-11-27 (Session 2, closure)
- **Verified:** the user approved E02-T23 and ADR-011 ("Approve", 2026-11-27).
- **Changes:** status `approved`; brief moved to `tasks/completed/`; epic and plan lines ticked; ADR-011 `APPROVED (2026-11-27)` in its header, `INDEX.md` and `QUICK-REFERENCE.md`; ADR-006 D3 marked superseded in part; `tasks/README.md` Last Updated.
- **Next:** commit on the user's request; the next task only when the user selects it.
