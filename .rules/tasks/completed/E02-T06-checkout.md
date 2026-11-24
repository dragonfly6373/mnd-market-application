# E02-T06 Checkout (J5)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D5, D8; [ADR-003](../../adr/003-backend-storefront-contracts.md) D4, D5; [ADR-004](../../adr/004-web-sign-in-session.md) D6; [ADR-005](../../adr/005-cart-client-contract.md); [ADR-006](../../adr/006-checkout-client-flow.md) D1–D8 (approved 2026-11-24); [SAD](../../specs/02-1_SAD_Storefront.md) §4 J5, §7
- **Backend Contracts:** `/carts/{cartId}/checkout`, `/checkout/authorize` (built); stall rules and `403 signInRequired` backend E07-T19; `vietqr_direct` E07-T18; completion route `POST /carts/{cartId}/checkout/complete` (backend E07-T20, built; [backend ADR-048](../../backend-api/adr/048-market-buyer-storefront-client.md) D7, D11). E07-T18 and E07-T19 approved, not built. **Blocker for the real contract:** R12 `MARKET-REQ-2026-11-24-stall-checkout-details.md` (pending; provisional mock)
- **Prerequisites:** E02-T04 (approved 2026-11-24, `20b53a1`, `ff4b1a7`), E02-T05 (approved 2026-11-24, `2e84b99`)
- **Status:** approved (2026-11-24)

## Objective
Checkout on the web (the Mini App follows in E02-T09): fulfillment mode, cluster delivery address (block and unit) or pickup, payment method from what the backend offers (`cod`, `vietqr_direct`), note; `signInRequired` starts sign-in and retries; checkout, authorize, then the completion route returns the order ID and opens payment instructions. The address is sent to the backend and kept only in the query cache (SAD §12).

## Acceptance Criteria
- [x] Form validation shows backend field errors by `field`; double submission is impossible
- [x] `403 signInRequired` → sign-in → retry lands back on the filled form
- [x] Completion is idempotent from the client side: a retry after a network error does not create a second order (uses the backend's replay behaviour from E07-T20)
- [x] axe clean; 360 px
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [x] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [x] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-24 (Session 1)
- **Verified:**
  - Activated by the user (E02-T06 selected 2026-11-24, with E02-T04 approved the same day). The E02-T04 close-out is uncommitted and goes into this task's first commit.
  - Backend, read 2026-11-24 (Cart SAD §9, §12, §13; Epic 07; backend ADR-047 D7, D9; ADR-048 D5, D7, D11; backend source read-only: `cart/dto/PrepareCheckoutRequest.java`, `CartController`, payment adapters):
    - Built:
      - `POST /carts/{id}/checkout` `{providerId}` → `CheckoutSnapshotResponse` (operation ID, totals, lines, address and calculation snapshots, payment collection and session); `409` for incomplete totals or a changed total or provider; `POST …/checkout/reset`;
      - `POST …/checkout/authorize` `{sessionId}`;
      - `POST …/checkout/complete` `{sessionId}` → `{cartId, orderId, operationId, orderStatus, currencyCode, replayed}`, a replay returning the same order (E07-T20).
      - Provider `cod` exists (`CodGatewayAdapter`).
    - Not built: `vietqr_direct` (E07-T18); the stall rules, which offer only `cod` and `vietqr_direct`, and `403 signInRequired` for a guest cart (E07-T19).
    - **Gap 1:** no route sets a cart's fulfillment mode (self-delivery or pickup), a delivery address in the cluster (block and unit), or a buyer note. `PrepareCheckoutRequest` is `{providerId}` only, and the Cart SAD says destination and shipping-option mutations are not exposed. Yet the order detail (ADR-048 D5) carries `fulfillment.mode` and the buyer's delivery address.
    - **Gap 2:** no route lists the payment methods a cart offers.
- **References Consulted:** ADR-001 D5, D8; ADR-003 D4, D5; ADR-004 D6; ADR-005; SAD §4 J5, §7, §12; the backend records above.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Blockers/Decisions:** gaps 1 and 2 need a backend request and user decisions; raised with the startup statement.
- **Next:** startup statement, then wait for approval before editing.


### 2026-11-24 (Session 1, startup)
- **Blockers/Decisions:** the user answered the three activation questions (2026-11-24):
  - checkout details: write R12 (fulfillment mode, block and unit, note on the cart; offered payment methods) and build against a provisional mock;
  - payment: show `cod` and `vietqr_direct` until R12 answers;
  - buyer phone: none; R12 asks the backend.
  - Written: R12 in `backend-api/input/`, and [ADR-006](../../adr/006-checkout-client-flow.md) (PROPOSED).
- **Next:** user review of ADR-006; after approval, implement.

### 2026-11-24 (Session 1, ADR approved)
- **Blockers/Decisions:** the user approved ADR-006 ("Approved", 2026-11-24).
- **Next:** implement in `shared-logic` (checkout API, `toCart` R12 fields, cart mock checkout routes), then `ui`, then `buyer-web`.

### 2026-11-24 (Session 1, implementation)
- **Hypothesis:** a submit saves the details (R12), then prepares with the method, then completes, and lands on `/orders/{orderId}/payment`. A guest is refused at preparation (`403 signInRequired`) *after* the details are saved, so the claimed cart gives them back after sign-in, and nothing reaches browser storage. A lost completion answer is retried with the same session and yields one order. Discriminating checks: the tests below and the mutations.
- **Verified** (Node 22.22.2, from the repository root):
  - `yarn lint`: clean.
  - `yarn test`: 38 files, 317 tests passed (304 before).
    - **New** `shared-logic/src/checkout/checkout.test.js`:
      - the call order (`PUT …/fulfillment`, `POST …/checkout`, `POST …/checkout/complete`), and the cart forgotten afterwards;
      - details read back with `paymentMethods`;
      - one reset when an earlier attempt used another method;
      - a dropped completion answer retried with the same session, giving one order;
      - `signInRequired` for a guest, with the cart kept; `stallNotOperating` once the stall closes;
      - backend field errors in Vietnamese;
      - `toCheckoutDetails` checks.
    - **New** `ui/src/components/Checkout.test.jsx`:
      - modes, the address only for delivery, the note, and payment, with nothing preselected; the submitted values;
      - saved values; a single mode preselected;
      - field errors with `aria-invalid` and `aria-describedby`; the first invalid field focused, or the first radio for a payment error;
      - pending disables submit;
      - axe.
    - **New** `buyer-web/src/pages/Checkout.test.jsx`:
      - **signed in:** `/cart` "Đặt hàng" → `/checkout`, axe, client errors and focus, then the order; exactly three calls with bodies `{mode, address}`, `{providerId: "cod"}`, `{sessionId}`; the cart forgotten; no address in storage;
      - **guest:** filled form → `403` → `/sign-in?returnTo=%2Fcheckout%3Fpayment%3Dvietqr_direct` with the notice → callback → the claim → the form filled from the backend cart, VietQR checked, nothing completed → the order with `{providerId: "vietqr_direct"}`; no address or note in storage;
      - **stall closed before the order:** explained; with the details request held open, a second click lands while the first submission runs, and one `PUT` is sent.
  - `yarn check:deps`: "Dependency direction OK."
  - `yarn build`: both apps built. No mock IDs (including `ps_mock_`, `order_mock_`) in `dist` or `www`.
  - `yarn test:e2e`:
    - buyer-web 38 passed (36 before). New `e2e/checkout.spec.js` (phone-360 and desktop), with the real `oidc-client-ts` and the stand-in issuer:
      - guest stall → cart → checkout, filled, 360 px, axe → `403` → sign-in notice → provider → back on `/checkout?payment=vietqr_direct` with the block, unit and VietQR; no completion yet → the order page, one completion, axe;
      - every storage write recorded, and none contains the block, unit or note.
    - buyer-zalo-app 13 passed (unchanged; no checkout in the Mini App until E02-T09).
  - Screenshot looked at (360 px): the filled checkout form.
  - Mutations, each caught and then reverted:
    - no completion retry (1 failure);
    - no reset (1);
    - details saved after preparation instead of before (7).
  - `git diff --check`: clean.
  - Not run: the real backend. R12, E07-T18 (`vietqr_direct`) and E07-T19 are not built; E02-T08.
- **References Consulted:**
  - ADR-006; Cart SAD §9, §12, §13;
  - backend `PrepareCheckoutRequest`, `CheckoutSnapshotResponse`, `PaymentSessionResponse`, `CartController`, `CodGatewayAdapter`;
  - `api-client` `fieldErrors`.
- **Changes:**
  - `packages/shared-logic`:
    - new `src/checkout/checkout.js` with its test;
    - `carts/carts.js` (`toCart` reads `fulfillment`, `paymentMethods`);
    - `mocks/carts.mock.js` (details, checkout, reset, completion, E07-T19 refusals); `index.js`.
  - `packages/ui`: new `components/Checkout.jsx` with its test, and `styles/_checkout.scss`; `styles/index.scss`; `index.js`.
  - `apps/buyer-web`:
    - new `pages/CheckoutPage.jsx`, `pages/OrderPaymentPage.jsx`, `pages/Checkout.test.jsx`, `e2e/checkout.spec.js`;
    - `pages/CartPage.jsx` ("Đặt hàng"); `pages/SignInPage.jsx` (the checkout notice); `app/routes.jsx`; `_layout.scss`.
  - Records:
    - SAD §4 (routes, J5), §5.4 (checkout, mocks), §7, §9 (R12), §12;
    - ADR-006 and `INDEX.md`; `QUICK-REFERENCE.md`;
    - R12 in `backend-api/input/`.
- **Blockers/Decisions:**
  - Local choices:
    - the order page is a confirmation until E02-T07;
    - the order ID shown is the backend's `orderId` (the display ID comes with E02-T07 or E02-T10);
    - the stall's opening hours are not checked before submit (the backend refuses).
  - Provisional: R12, E07-T19 codes, `vietqr_direct` (E07-T18).
- **Next:** user review.

### 2026-11-24 (Session 3: aligned with backend ADR-056, ADR-057, ADR-058)
- **Context:** At the E02-T07 selection, the backend had accepted R10 (backend ADR-056), R11 (ADR-057, as requested) and R12 (ADR-058, with changes). None of them is built yet (backend E07-T21, E07-T22, E03-T13, E08-T17, E19-T04). The user chose to align E02-T06 before approving it.
- **Verified:**
  - `yarn lint` is clean; `yarn test`: 38 files, 319 tests (317 before); `yarn check:deps` is OK.
  - `yarn build` passes for both apps, and no mock ID appears in `dist/` or `www/`.
  - `test:e2e`: buyer-web 38/38, buyer-zalo-app 13/13.
- **References Consulted:**
  - Backend ADR-056 D1–D5, ADR-057 D1–D4, ADR-058 D1–D12.
  - Cart SAD §9, §15.
  - The built backend's `CartCheckoutService.requireCheckoutable` and `ConflictException`: an incomplete-totals or changed-attempt `409` carries `DOMAIN_CONFLICT`, with the reasons only in the message.
- **Changes:**
  - `shared-logic/src/mocks/carts.mock.js`:
    - lines have `title` (the variant's title, else the product's), `productTitle` and `subtotal`;
    - totals list `fulfillment_missing` until the details are set;
    - checkout refuses those totals with `409 DOMAIN_CONFLICT`, and a changed attempt too (was `checkoutChanged`);
    - `409 fulfillmentModeUnavailable`;
    - `PUT …/fulfillment`: at most 64 characters, no control characters, `400` on `address` for a pickup with an address;
    - a completed cart stays readable (`paymentMethods: []`);
    - the claim returns the cart detail, and the guest's details replace the target's (dropped if the mode is no longer offered).
  - `carts/carts.js`: the dish name comes from `productTitle`.
  - `checkout/checkout.js`:
    - a codeless `409` from prepare reads the cart: incomplete totals give `details-required` for `fulfillment_missing`, otherwise `cart-changed`, with no reset; complete totals reset once;
    - `fulfillmentModeUnavailable` is an error on `mode`;
    - `ADDRESS_MAX_LENGTH` 64, checked on the client.
  - `ui`: `CheckoutForm` sets `maxLength` on block and unit; the `CartView` note ignores `fulfillment_missing`.
  - Tests: the carts, checkout, and Cart UI tests now cover the merge and its details, `productTitle`, the details-missing path, the mode refusal, and the 64-character limit.
  - Records: `tasks/README.md` (R10–R12 outcomes); `adr/INDEX.md` (outcomes and a correction note for ADR-006 D8); `QUICK-REFERENCE.md`; SAD §5.4, §7, §9, §12.
- **Blockers/Decisions:** none new. ADR-006 is unchanged (approved); the change from `fulfillmentRequired` to `incompleteReasons` is recorded in the INDEX correction note.
- **Next:** user review.

### 2026-11-24 (Close)
- **Approved** by the user on 2026-11-24, after the Session 3 alignment (commits `949a96e`, `9d6803e`). Closed per RULES §12; the close-out goes into E02-T07's first commit.
