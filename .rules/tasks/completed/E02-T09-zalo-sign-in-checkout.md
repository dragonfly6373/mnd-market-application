# E02-T09 Zalo Mini App Sign-In and Checkout (J8, J5–J6 in Zalo)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (local only, no remote push)
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-003](../../adr/003-backend-storefront-contracts.md) D4 (Mini App sign-in: `getAccessToken()` and an optional `getPhoneNumber()` in one step, `POST /auth/zalo-mini-app`, then `POST /me/customer`; unsupported login states explained; `accountLinkAvailable` notice), D5; [ADR-001](../../adr/001-storefront-architecture.md) D7 (tokens in memory only); [ADR-005](../../adr/005-cart-client-contract.md) D5 (claim at sign-in); [ADR-006](../../adr/006-checkout-client-flow.md) D1–D8 (web checkout, to be reused); [ADR-007](../../adr/007-payment-instructions-client.md) D8 (payment screen shared for the Mini App); [ADR-011](../../adr/011-offered-payment-methods-only.md) D1, D2; [ADR-012](../../adr/012-zalo-mini-app-sign-in.md) D1–D5 (approved 2026-11-27 in this task); [SAD](../../specs/02-1_SAD_Storefront.md) §2, §3, §4 J5, J6, J8, §5, §12
- **Backend Contracts:**
  - **Approved, not built:** `POST /auth/zalo-mini-app` `{accessToken, phoneToken?, deviceToken?}` → `LoginResponse` with `accountLinkAvailable`; `400 invalidPhoneToken`; `503` when Zalo is unreachable; behind `iam.zalo-mini-app.enabled` ([IAM SAD](../../backend-api/specs/02-1_SAD_IAM_Management.md) §16; [backend ADR-049](../../backend-api/adr/049-buyer-self-registration-zalo-mini-app-sign-in.md) D2, D3; backend **E02-T25**, backlog). Client facts: [Zalo Mini App platform reference](../../backend-api/specs/E02-T25_Zalo_Mini_App_Platform_Reference.md) §2, §3 (the phone token is single-use, 2 minutes).
  - **Open request:** R20 `MARKET-REQ-2026-11-27-zalo-mini-app-session-bearer.md` (clarification, pending): the bearer when `AUTHENTICATED` has no verified phone, the trusted `deviceToken`, later sign-ins and renewal.
  - **Built:** `POST /me/customer` (backend E06-T13); the cart routes, the cart read and checkout preparation and completion (E07-T05, E07-T20, E07-T21); `GET /me/orders/{orderId}` (E08-T06-B).
  - **Still provisional, as on the web:** `PUT /carts/{id}/fulfillment` (E07-T22), the stall rules (E07-T19), the payment instructions (R13, E08-T15, E07-T18).
- **Prerequisites:** E02-T04, E02-T05, E02-T06, E02-T07 approved. Backend E02-T25 not built: **the user chose on 2026-11-27 to start this task behind a provisional mock** (RULES §3 rule 4). This departs from the epic's rule that a Phase C brief is written early only when its backend tasks are built; the user's decision wins (RULES §2), and the task can reach `ready for review` only with E02-T25 recorded as its blocker for E02-T08.
- **Status:** approved (2026-11-27)

## Objective
Let a buyer sign in inside the Zalo Mini App and place and pay for an order there, reusing the web's shared logic and UI:
- **Sign-in (J8 in Zalo):** a `platform/zalo.js` binding for `getAccessToken()` and `getPhoneNumber()` (the phone prompt optional: declining continues without it); a shared-logic `completeZaloSignIn` that posts `/auth/zalo-mini-app`, keeps the session in memory only, then `POST /me/customer` (and the existing guest cart claim). Login states other than `AUTHENTICATED` are explained and stop, as on the web. `accountLinkAvailable` shows a notice only (the OTP link is backend E02-T26, later). `invalidPhoneToken` retries without the phone or asks again.
- **Checkout and payment (J5, J6 in Zalo):** "Đặt hàng" on the Mini App cart, the Mini App `/checkout` with the shared `CheckoutForm` and `useCheckout` (ADR-006, ADR-011), sign-in on `403 signInRequired` without leaving the app, and `/orders/{orderId}/payment` with the shared payment components (ADR-007 D8).
- A provisional mock route for `POST /auth/zalo-mini-app` shaped like IAM SAD §16, and a Zalo SDK stand-in for tests.

**Excluded:** the identity link (backend E02-T26); the Mini App order list (J7); Zalo contact (E02-T11); nearest clusters (E02-T15); Web Push; any change to the web journey beyond moving shared code.

## Acceptance Criteria
- [x] A buyer can sign in from the Mini App with and without sharing the phone; the request carries the tokens only in its body; no token, phone token, or Zalo user ID is stored, logged, or put in a URL (ADR-001 D7, SAD §12).
- [x] `phoneVerificationRequired`, a second factor, `invalidPhoneToken`, `503`, and a declined consent each give a Vietnamese explanation and a way on; `accountLinkAvailable` shows its notice.
- [x] After sign-in, `POST /me/customer` runs once and guest carts are claimed (ADR-005 D5).
- [x] The Mini App checkout and payment screens behave as the web's (ADR-006, ADR-007, ADR-011), including the `403 signInRequired` round trip that keeps the filled form.
- [x] Unit tests for the new shared code and pages; Mini App e2e at phone width with the Zalo stand-in; `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, both apps' `test:e2e`; the web journey unchanged.
- [x] SAD (J5, J6, J8, §5, §12) and the ADR index updated; any new decision recorded in an ADR.

## Implementation Steps
- [x] Read IAM SAD §16, backend ADR-049 D2–D3, the Zalo reference §2–§3, §6; ADR-003 D4; our `auth/sign-in.js`, the session store, `platform/zalo.js`, the web `SignInPage`, `CheckoutPage`, `OrderPaymentPage`, the Mini App shell and its e2e Zalo stand-in.
- [x] Settle the open decisions with the user; write an ADR if they set new rules (ADR-012, PROPOSED; R20 written).
- [x] Slice 1: sign-in (shared logic, mock route, Zalo binding, Mini App screen), test first.
- [x] Slice 2: checkout and payment in the Mini App, reusing the shared code.
- [x] Gates, SAD and ADR updates.

## Decisions (user, 2026-11-27; ADR-012)
- Sign-in is offered in the Mini App header and enforced at checkout (`403 signInRequired`).
- The phone is asked only the first time on a device (and later when linking or updating it): the backend's `deviceToken` is kept in Zalo native storage, so later sign-ins and renewals need no prompt.

## Session Notes & Progress Ledger
### 2026-11-27 (activated)
- **Verified:** selected by the user ("2", 2026-11-27) after E02-T23 closed (commit `31faa8b`). Backend: E02-T25 is listed in the backend master index (`tasks/README.md` line 172) and not in `completed/`; IAM SAD §16 says "E02-T25 and E02-T26 not implemented". E06-T13 is in the backend `tasks/completed/`. Our E02-T04 to E02-T07 are in `tasks/completed/`. Workspace clean on `main`.
- **References Consulted:** Epic 02 E02-T09 line and its Phase C rule; plan line 68; ADR-003 D4; IAM SAD §16; the Zalo reference outline; the Mini App's `src/` (routes: home, clusters, stall, cart; no sign-in, checkout or payment yet).
- **Changes:** this brief; the epic line links it.
- **Next:** after approval of the startup statement, step 1.

### 2026-11-27 (Session 1, step 1 and decisions)
- **Decision:** the user answered the startup statement's questions (taken as its approval): sign-in "in the header, and enforced at checkout"; the phone "only the first time (on initial account setup), or when linking/updating". Reading the backend docs showed that this conflicts with the new-device check unless the device token is kept (below); the user then chose to keep it in Zalo native storage. Recorded in ADR-012 (PROPOSED), which supersedes ADR-003 D4 in part and, for that one token, ADR-001 D7 and ADR-004 D4.
- **Findings (backend docs):**
  - A verified-phone identity on an untrusted device gets `DEVICE_VERIFICATION_PENDING` (OTP, not offered); a matching `phoneToken` passes the check (backend ADR-049 D3). Devices are trusted by a `deviceToken` (30 days, sliding). Sessions last 15 minutes. ADR-004 D4 keeps no device token, so without a change every Mini App sign-in would need the phone.
  - IAM SAD §9: for OIDC without a verified phone, no token is minted and the ID token is the bearer. IAM SAD §16 does not say what a Zalo `AUTHENTICATED` without a verified phone carries; a Zalo access token is not documented as a bearer. This covers a declined consent and `accountLinkAvailable`. Sent as **R20** (`.rules/backend-api/input/MARKET-REQ-2026-11-27-zalo-mini-app-session-bearer.md`), with the device-token and renewal questions.
- **References Consulted:** IAM SAD §9, the new-device login rules, §16; backend ADR-049 §1, D1–D7; Zalo reference outline (§2, §3, §6); ADR-003 D4; `packages/shared-logic/src/auth/sign-in.js`; `apps/buyer-zalo-app/src/platform/zalo.js`, `app/routes.jsx`.
- **Changes:** ADR-012 (new, PROPOSED); `adr/INDEX.md` (ADR-012 row, R20 row, Last Updated); `adr/QUICK-REFERENCE.md`; `tasks/README.md` (R20, Last Updated); R20 in `backend-api/input/`; this brief.
- **Approved:** ADR-012 ("Approve", 2026-11-27).
- **Next:** slice 1 (sign-in), test first; the mock returns a `sessionToken` in every `AUTHENTICATED` response, as R20 asks, marked provisional.

### 2026-11-27 (Session 1, slice 1: sign-in)
- **Hypothesis:** the web's session store and `loadCustomer` carry over unchanged; the Mini App needs only a Zalo exchange, the kept device token, and a silent renewal. Discriminating checks: the phone is not asked with a kept token (an unaskable phone token would fail the e2e); a renewal makes no `/me/customer` call.
- **Changes:**
  - `packages/shared-logic`: `auth/zalo-sign-in.js` (`signInWithZalo`, `renewZaloSession`, `useZaloSessionRenewal`, `forgetZaloDevice`, `ZALO_DEVICE_KEY`, `ZALO_RENEW_AFTER_MS`), exported from `index.js`; `auth/sign-in.js` gains `SignInProblem.ZALO_UNAVAILABLE`, `PHONE_INVALID`, `RENEWAL_NEEDS_PHONE` and exports `LoginState`; `stores/session-store.js` gains `renew(token)` (keeps the customer ID, so a renewal never looks signed out to `openCart`); `mocks/auth.mock.js` (provisional `POST /auth/zalo-mini-app` per IAM SAD §16 and R20's example, and the built `POST /me/customer`), registered in `mocks/index.js`.
  - `apps/buyer-zalo-app`: `platform/zalo.js` `zaloSignIn` (`getAccessToken`, `getPhoneToken` from zmp-sdk); `app/zalo.js` (`ZaloProvider`, `useZalo`); `App.jsx` takes `zalo`; `AppLayout.jsx` account bar (`.app-bar`: "Đăng nhập" / "Tài khoản" → "Đăng xuất", which forgets the device), the renewal hook, and the "Phiên đăng nhập đã hết hạn." notice when a renewal fails; `/sign-in` (`pages/SignInPage.jsx`) with the ADR-012 D5 outcomes; styles.
  - Browser checks: a fourth build `zaloStandIn` (`node_modules/.cache/e2e-www-zalo-stand-in`) with `zmp-sdk/apis` aliased to `e2e/zmp-sdk-stand-in.js` when `ZMP_SDK_STAND_IN=true` (`vite.config.js`); the deploy build in `www/` is unchanged (no stand-in, no mock strings).
- **Layout note:** the Mini App had no header (Zalo draws its top bar). ADR-012 D1's "header" is a slim account bar under Zalo's bar, holding only the account entry.
- **Verified:**
  - Tests were written before the code, but not run in between, so the first failure was not observed. Focused: shared-logic `npx vitest run src/auth src/stores` 43/43 (12 new Zalo tests); Mini App `npx vitest run` 26/26 (7 new in `SignIn.test.jsx`; `App.test.jsx` now expects the account bar).
  - `yarn lint` OK; `yarn test` 48 files, 437/437; `yarn check:deps` OK; `yarn build` OK; `yarn test:e2e` web 64/64, Mini App 18/18 (new `sign-in.spec.js`: sign in, again without the phone on the same device, sign out; the link notice; axe and no overflow at 360 px). Screenshots `sign-in.png`, `signed-in.png`, `sign-in-link-notice.png` checked.
  - Storage: only `mnd-market.zalo-device` holds a token; no `zat_`, `pht_`, `ses_mock` in storage or in any URL. No `dev_mock`, `zat_`, `ses_mock`, or `__zaloStandIn` in `buyer-web/dist` or `buyer-zalo-app/www`.
- **Next:** slice 2, checkout and payment in the Mini App.

### 2026-11-27 (Session 1, slice 2: checkout and payment; ready for review)
- **Changes:**
  - `apps/buyer-zalo-app`: `pages/CheckoutPage.jsx` (the web's, without the page-title hook), `pages/OrderPaymentPage.jsx` (the web's, without the order-detail link; the QR saved with `useZalo().saveImage`), `pages/order-states.jsx`, `CartPage.jsx` "Đặt hàng"; routes `checkout`, `orders/:orderId/payment`; styles. `platform/zalo.js` `zaloSignIn` renamed `zaloBinding`, gaining `saveImage(blob)` (`saveImageToGallery({ imageBase64Data })`, ADR-007 D4); the stand-in gains `saveImageToGallery`.
  - Tests: `pages/Checkout.test.jsx` (3: the guest round trip through Zalo sign-in to the VietQR screen, cash, no payment method); `e2e/checkout.spec.js` (guest → 403 → Zalo sign-in → filled form → one order → QR saved to the gallery via the stand-in; axe, no overflow at 360 px).
  - Records: SAD §3 (layout, Zalo binding), §4 J5, J6, J8, §5.4 (Zalo sign-in), §9 (Zalo sign-in row), §12 (the device token), §14 (login states decided); ADR `INDEX.md` (ADR-003, ADR-007, ADR-011, ADR-012 rows; Last Updated); epic line.
- **Verified:**
  - `yarn lint` OK; `yarn test` 49 files, 440/440; `yarn check:deps` OK; `yarn build` OK.
  - `yarn test:e2e`: the first full run had one timeout in buyer-web `checkout.spec.js` (phone-360, the guest sign-in test, 32.8 s against the 30 s limit); slice 2 changed no web or shared code. Alone it passed 4/4 (13.2 s for that test), then two full runs passed: web 64/64 and Mini App 19/19 each time. Recorded as a slow test, not fixed here.
  - Screenshots at 360 px checked: `checkout.png` (filled form), `payment.png` (VietQR, "Lưu ảnh mã QR"), plus slice 1's.
  - Bundles: no `dev_mock`, `zat_`, `ses_mock`, or `__zaloStandIn` in `buyer-web/dist` or `buyer-zalo-app/www`.
- **Not verifiable here:** the real Zalo calls (`getAccessToken`, `getPhoneNumber`, `saveImageToGallery`, which may need a permission in the Zalo app settings) and the real `POST /auth/zalo-mini-app`; both wait for a device check with live credentials and backend E02-T25 (E02-T08).
- **Roadmap notes:** the Mini App has no order list or detail (J7); ADR-003 D5's Mini App part needs a later task. The page glue for checkout and payment is now in both apps (the form, hooks, and payment components are shared).
- **Blockers/Decisions:** backend E02-T25 (not built) and R20 (pending) before E02-T08.
- **Next:** user review of E02-T09.

### 2026-11-27 (Session 2, closure)
- **Verified:** the user approved E02-T09 ("Approve", 2026-11-27).
- **Changes:** status `approved`; brief moved to `tasks/completed/`; epic and plan lines ticked; ADR `INDEX.md` statuses (ADR-003, ADR-007, ADR-011, ADR-012) and Last Updated; ADR-012's task link; `tasks/README.md` Last Updated.
- **Next:** commit on the user's request; E02-T08 still waits for backend E02-T25, E07-T22, E07-T19, E07-T18, E08-T15, E08-T17 and R20.
