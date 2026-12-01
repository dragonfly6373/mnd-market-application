# Epic 02: Buyer Journey

**Status:** APPROVED (2026-11-23); revision for ADR-003 approved 2026-11-23.
**Goal:** the ADR-001 D1 success criteria: the phase 1 buyer journey on web and Zalo against accepted backend contracts (Phase B), then the request-dependent features (Phase C).
**Ownership:** `apps/buyer-web`, `apps/buyer-zalo-app`, and feature code in `packages/api-client` and `packages/shared-logic`.

## Reading List
- [ADR-001](../adr/001-storefront-architecture.md) D4–D11, D14
- [ADR-002](../adr/002-shared-ui-package.md) (shared UI)
- [ADR-003](../adr/003-backend-storefront-contracts.md) (backend contracts; supersedes parts of ADR-001)
- [Storefront SAD](../specs/02-1_SAD_Storefront.md) §2–§13
- [Plan](../plans/storefront-plan.md) Phases B and C
- Backend:
  - [Local Market SAD §8](../backend-api/specs/02-14_SAD_Local_Market.md);
  - [backend ADR-047](../backend-api/adr/047-local-market-residential-mvp.md), [ADR-048](../backend-api/adr/048-market-buyer-storefront-client.md), [ADR-049](../backend-api/adr/049-buyer-self-registration-zalo-mini-app-sign-in.md), [ADR-050](../backend-api/adr/050-buyer-order-status-notifications.md);
  - [backend storefront plan](../backend-api/plans/market-buyer-storefront-plan.md).

## Prerequisites and Boundaries
- Prerequisite: Epic 01 complete (2026-11-23).
- **Before a backend task is built:** a task uses a provisional `*.mock.js` adapter, shaped exactly like the backend's approved contract. It can reach `ready for review` only with the backend dependency recorded. E02-T08 requires the real contracts.
- **Phase C briefs** are written when Phase C opens, after E02-T08, or earlier if the user selects a Phase C task whose backend tasks are built.

## Tasks

### Phase B
Order: E02-T13 first, then T01 → T07. E02-T14 can run at any point before T08.

- [x] **E02-T13: Single storefront key (ADR-003 D2, D3).** **Complete (approved 2026-11-23):** [brief](completed/E02-T13-storefront-key.md); commit `b73ed07`; `yarn test` 188/188, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 14/14 web and 8/8 Zalo, including missing-key and invalid-key builds.
  - The `shared-logic` cluster store becomes `{id, name, salesChannelId, regionId}`, persisted as version 2.
  - The API client sends the configured `VITE_STOREFRONT_PUBLISHABLE_KEY` (`pk_` only); a missing or invalid key shows a configuration error screen in both apps.
  - `local.env.example` lists the key and the Mini App's absolute API URL.
  - Backend: none (the key value is per-environment configuration from the backend team).
- [x] **E02-T01: Cluster picker (J1).** **Complete (approved 2026-11-23):** [brief](completed/E02-T01-cluster-picker.md); commits `32bd4a4`, `8d21a45`; `yarn test` 215/215, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 22/22 web and 10/10 Zalo; provisional mock until backend E19-T04. Clusters nearest first on the web, with optional location permission; alphabetical in the Mini App until R7; persists the selected cluster with its `salesChannelId` and `regionId`. Backend: E19-T02, E19-T04 (backend ADR-048 D2); R7.
- [x] **E02-T02: Home discovery and listings (J2).** **Complete (approved 2026-11-23):** [brief](completed/E02-T02-home-discovery.md); commit `4403795`; `yarn test` 246/246, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 26/26 web and 11/11 Zalo; provisional mock until backend E19-T04. Time-slot heading and default chip, category chips, search `q`, `at=HH:mm`, fulfillment filter, paginated listings. Backend: E19-T04.
- [x] **E02-T03: Stall detail (J3).** **Complete (approved 2026-11-23):** [brief](completed/E02-T03-stall-detail.md); commit `0261e1d`; `yarn test` 265/265, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 30/30 web and 12/12 Zalo; provisional mock until backend E19-T04 and R8. Name, location label, today's hours, operating now, fulfillment modes, products. No phone; contact comes in E02-T11. Backend: E19-T04; R8 (stall products, requested 2026-11-23).
- [x] **E02-T04: Cart and stall-switch dialog (J4).** **Complete (approved 2026-11-24):** [brief](completed/E02-T04-cart.md); commits `20b53a1`, `ff4b1a7`; `yarn test` 304/304, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 36/36 web and 13/13 Zalo; R10, R11 and E07-T19 provisional. Guest and customer carts per stall, created in the cluster's `salesChannelId`; add, change quantity, remove; backend totals; the D6 dialog; claims the guest carts at sign-in (moved from E02-T05, ADR-004 D7); ADR-005. Backend: `/carts` and the claim (built), E07-T19; R9, R10, R11.
- [x] **E02-T05: Web Google sign-in (J8 web).** **Complete (approved 2026-11-24):** [brief](completed/E02-T05-web-sign-in.md); commit `2e84b99`; `yarn test` 285/285, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 34/34 web and 12/12 Zalo, against a stand-in OIDC issuer; real issuer and backend at E02-T08.
  - Asked for at checkout, and available from the header (ADR-003 D4); the session is kept in memory (ADR-004 D4, D5).
  - Redirect sign-in with `oidc-client-ts` against the backend's issuer; handles `AUTHENTICATED` only and explains the other outcomes (ADR-004 D1–D3).
  - Calls `POST /me/customer` (ADR-004 D6). The guest cart claim moved to E02-T04 (D7).
  - Backend: OIDC configuration, E02-T24 (built), E06-T13 (built).
- [x] **E02-T06: Checkout (J5).** **Complete (approved 2026-11-24):** [brief](completed/E02-T06-checkout.md); commits `949a96e`, `9d6803e`; `yarn test` 319/319, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 38/38 web and 13/13 Zalo; backend ADR-056 and ADR-058 (our R10, R12), E07-T18 and E07-T19 provisional. `/checkout` from "Đặt hàng": mode, block and unit, note, and payment method saved on the backend cart and read back after sign-in; save → prepare → complete, reset once, completion retried with the same session; `/orders/{orderId}/payment` placeholder until E02-T07. Web only; the Mini App follows in E02-T09.
  - Fulfillment mode; a cluster delivery address (block and unit) or pickup; payment method `cod` or `vietqr_direct`; a note.
  - `403 signInRequired` leads to sign-in, then a retry.
  - Checkout, authorize, then the completion route returns the order ID (ADR-003 D5).
  - Backend: E07-T18, E07-T19, E07-T20.
- [x] **E02-T07: Payment instructions (J6).** **Complete (approved 2026-11-25):** [brief](completed/E02-T07-payment-instructions.md); commits `018116d`, `dc7f0f5`; `yarn test` 348/348, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 40/40 web and 13/13 Zalo; `GET /me/orders/{orderId}` built, R13 (instructions), E08-T15 and E07-T18 provisional. `/orders/{orderId}/payment`: the order first; for VietQR the backend's payload drawn unchanged with `uqr` (decoded back with `jsqr` on screen and from the saved PNG), amount, payee and reference with copy and a manual fallback, "Lưu ảnh mã QR"; cash instructions; confirmed, cancelled, unavailable and signed-out states (ADR-007, ADR-009 D2). Web only; the Mini App follows in E02-T09.
- [x] **E02-T14: First paint from the HTML (ADR-001 D14).** [Brief](completed/E02-T14-fcp-app-shell.md) (approved 2026-11-26; ADR-010; FCP median 616 ms, budget 1,000 ms).
  - `buyer-web` paints an app-shell skeleton from `index.html`, with critical CSS generated at build time from the `packages/styles` tokens (ADR-001 D12).
  - Target: `measure:fcp` median under 1,000 ms (baseline 1,784 ms, SAD §13).
  - Backend: none.
- [x] **E02-T20: Home category row without layout shift (J2 follow-up).** **Complete (approved 2026-11-26):** [brief](completed/E02-T20-home-category-row-shift.md); commit `52b52e2`; `yarn test` 367/367, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 52/52 web and 15/15 Zalo. While the categories load, empty chip outlines keep the row's height on both apps; returning-buyer CLS 0 at 360 px and on desktop (was 0.0125), asserted in `first-paint.spec.js`. Backend: none.
- [x] **E02-T21: Loading icon without a glyph shift (E02-T20 follow-up).** **Complete (approved 2026-11-27):** [brief](completed/E02-T21-loading-icon-glyph-shift.md); `yarn test` 380/380, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 58/58 web and 16/16 Zalo; returning-buyer CLS test 100/100 desktop and 50/50 at 360 px with `--repeat-each` (before: 5 failures in 40). `LoadingState` uses a CSS `Spinner` with no glyph; FCP median 624 ms. Backend: none.
- [x] **E02-T22: Align J1–J3 with the built backend contracts.** [Brief](completed/E02-T22-align-built-discovery-contracts.md). Backend E19-T02 and E19-T04 are built (E19-T04 approved 2026-11-26); compare the cluster, listing, category and stall-profile adapters and mocks with their documented contracts and fix drift, or ask the backend by `MARKET-REQ`. Added by the user 2026-11-27, when E02-T08 could not start. Backend: none new.
- [x] **E02-T23: Align the cart with the built cart read.** [Brief](completed/E02-T23-align-built-cart-read.md) (approved 2026-11-27; ADR-011 approved: only the cart's payment methods). Backend E07-T21 is built (approved 2026-11-24); compare `toCart()`, `carts.mock.js` and the ADR-006 D3 payment method fallback with Cart SAD §14 and the built `409 providerNotOffered`, and fix drift or ask by `MARKET-REQ`. Added by the user 2026-11-27. Backend: none new.
- [x] **E02-T30: Align stall hours, order lines and stall photos with the built backend.** [Brief](completed/E02-T30-align-built-hours-order-lines-photos.md) (approved 2026-11-27). `toStallProfile()` accepts `todayHours` `"HH:mm:ss"` and the stall mock sends it (backend ADR-067 D1); order lines show `productTitle`, falling back to `title`, with `variantTitle` as the option, and `orders.mock.js` sends `title` = the variant title (backend ADR-066 D4, E08-T18); the E02-T18 photo mock is compared with the built E19-T16 route and the CSP rule recorded (no CSP added). Added by the user 2026-11-27. Backend: none new.
- [ ] **E02-T08: Phase 1 acceptance gate.** [Brief](backlog/E02-T08-phase-1-gate.md). **Blocked (parked 2026-12-01):** code checkpoints done (R21 fallback, variant titles, mocks aligned with E08-T15 and E08-T17); the live run waits for the mnd-dev backend rebuild.
  - J1–J6 on the web and J1–J4 in the Mini App, against the real backend with mocks off. Mini App checkout comes with E02-T09 (ADR-001 §5 default 5).
  - Verify the D6 dialog.
  - Measure the D14 budgets: FCP, and the Zalo package and cold start on a device.
  - Confirm the Mini App origin (R6) on a device.

### Phase C (each waits for its backend tasks)
- [x] **E02-T09: Zalo Mini App sign-in and checkout (J8, J5–J6 in Zalo).** [Brief](completed/E02-T09-zalo-sign-in-checkout.md) (approved 2026-11-27; ADR-012; behind a provisional mock until backend E02-T25 and R20, user decision).
  - Sign-in: `getAccessToken()` plus an optional `getPhoneNumber()`, then `POST /auth/zalo-mini-app`, then `POST /me/customer`.
  - An `accountLinkAvailable` notice.
  - Turns on checkout and payment in the Mini App.
  - Backend: E02-T25, E06-T13; R6.
- [x] **E02-T10: My orders and buyer status wording (J7).** [Brief](completed/E02-T10-my-orders.md) (approved 2026-11-27; R19 open). `GET /me/orders[/{orderId}]`, with the `buyerStatus` wording table and the stall from `GET /local-market/stalls?storeId=`; no cancel. Backend: E08-T06-B, E19-T04, E07-T20.
- [x] **E02-T29: My orders in the Mini App (J7 in Zalo).** [Brief](completed/E02-T29-mini-app-orders.md) (approved 2026-11-27). `/orders` and `/orders/:orderId` in `buyer-zalo-app` with the shared E02-T10 code, "Đơn hàng của tôi" in the account bar, links to and from the payment screen (ADR-003 D5, Mini App part). Added by the user 2026-11-27; IDs E02-T24..T28 skipped (backend task IDs). Backend: E08-T06-B, E19-T04 (built); R19, R20.
- [x] **E02-T11: Contact via Zalo.** [Brief](completed/E02-T11-zalo-contact.md) (approved 2026-12-01), on the provisional stall mock until backend E19-T11. Mini App: `openChat` with the stall's `zaloUserId`. Web: a hint (ADR-003 D6). Backend: E19-T11.
- [x] **E02-T12: Order notifications by Web Push (`buyer-web`).** [Brief](completed/E02-T12-web-push-notifications.md) (approved (autopilot) 2026-12-01), on a provisional mock until backend E15-T04, E15-T08, E08-T16 (R22 asks for the response bodies). A service worker, a subscription after an explicit buyer action, and preferences. The Mini App has none (ADR-003 D7).
- [x] **E02-T15: Mini App clusters nearest first (J1 follow-up).** [Brief](completed/E02-T15-mini-app-nearby-clusters.md) (approved 2026-12-01), on a provisional mock of the route until backend E02-T28 and E19-T12; [ADR-013](../adr/013-mini-app-nearby-clusters.md) approved. The Mini App asks `zmp-sdk` for a location token and an access token after an explicit tap, and sends both in the body of `POST /local-market/clusters/nearby`; on `422 LOCATION_TOKEN_INVALID` or `503 LOCATION_UNAVAILABLE` it keeps the alphabetical list. The tokens and the position are never stored or logged. Backend: E02-T28, E19-T12 (backend ADR-054, the answer to R7). Added 2026-11-24 (user decision, backend recheck).
- [x] **E02-T31: Align cart and checkout refusals with the built `reason` codes (R21).** [Brief](completed/E02-T31-align-cart-refusal-reasons.md) (approved (autopilot) 2026-12-01). Backend ADR-069, E07-T24 built (not deployed to mnd-dev). The provisional stall and cart reads are gone; `yarn test` 514/514, `yarn lint` pass.
- [x] **E02-T32: Align the Mini App sign-in with the built route (R20, backend ADR-068).** [Brief](completed/E02-T32-align-zalo-sign-in.md) (approved (autopilot) 2026-12-01). Backend E02-T25 built (not deployed to mnd-dev); the built phone refusal is a message, not a code (R23). Live Zalo check stays with E02-T08.

### Stall profile and payment additions (ADR-008, ADR-009; approved 2026-11-25)
Plan: [stall-profile-plan](../plans/stall-profile-plan.md) for E02-T16..T18; E02-T19's plan is in the [VietQR deep link summary](../specs/VIETQR_DEEPLINK_PROCESSING_SUMMARY.md). None of them is part of the E02-T08 gate.
- [x] **E02-T16: Delivery-area badge (J3).** **Complete (approved 2026-11-26):** [brief](completed/E02-T16-delivery-area-badge.md); commit `2ca3452`; `yarn test` 350/350, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 40/40 web and 14/14 Zalo; on the provisional stall and cluster mocks (E19-T04, E19-T02). "Giao trong <cluster>" from the stall's own cluster (the selected one without a request, else `useCluster`), "Giao tận nơi" until known (ADR-008 D1).
- [x] **E02-T17: Dine-in seating and the stall's delivery note (J3).** **Complete (approved 2026-11-27):** [brief](completed/E02-T17-dine-in-and-delivery-note.md); `yarn test` 371/371, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 54/54 web and 15/15 Zalo; on the provisional stall mock (backend ADR-062, R14; E19-T14 after E19-T04, not built). Under the modes: the delivery note as plain text for a self-delivering stall, then "Có chỗ ngồi tại quầy · <n> chỗ" or without a count (ADR-008 D2).
- [x] **E02-T18: Stall photo gallery and full-screen viewer (J3).** **Complete (approved 2026-11-27):** [brief](completed/E02-T18-stall-photo-gallery.md); `yarn test` 379/379, `yarn lint`, `yarn check:deps` and `yarn build` pass, `yarn test:e2e` 58/58 web and 16/16 Zalo; on a provisional photo mock (backend ADR-063, ADR-064; E19-T15, E19-T16 not built). `StallPhotos` and `PhotoViewer` in `ui` (native `<dialog>`, wrap-around previous and next, shared `modal-dialog.js` with `ConfirmDialog`); photos load without a key or a layout shift. Still to check on a real Zalo client before E02-T08: `<dialog>` and the photo host (ADR-008 D3, D4, D6).
- [ ] **E02-T19: Banking-app buttons on the payment screen (J6).** **Deferred (2026-11-26):** backend ADR-061 defers banking-app links with no task, until banks or NAPAS publish a scheme (ADR-061 D4). Text buttons from the backend's `bankApps`, and an in-app browser hint, on `buyer-web` (ADR-009 D3, D4); the Mini App with E02-T09. Backend: R16 (with R13), E07-T18, E08-T15.

## Verification Gates
- Each task: lint, test, build; UI checked at phone width; Mini App checked in the Zalo simulator or a device when it changes.
- E02-T08: the Phase B exit gate in the plan.

## Notes
- 2026-11-23: epic proposed with the plan and approved by the user. Phase B briefs are written when Phase B opens (after E01-T07).
- 2026-11-23: revised after [ADR-003](../adr/003-backend-storefront-contracts.md) (backend ADR-048–050 adopted).
  - Added E02-T13 (storefront key) and E02-T14 (FCP app shell, which the user requested at the E01-T07 close).
  - Rescoped E02-T01 and T04–T12.
  - Phase B opened with Epic 01 complete, and its briefs are staged in `backlog/`.
  - Revision approved by the user 2026-11-23.
- 2026-11-25: extended with E02-T16..T19 from the intake of `input/StallProfile_Configuration.md` ([ADR-008](../adr/008-stall-profile-capabilities.md)) and `input/VietQR_DeepLink_Integration.md` ([ADR-009](../adr/009-vietqr-payment-conveniences.md)), E02-T16's brief is staged in `backlog/`; R14–R16 written. ADR-008, ADR-009, the plan, and this extension approved by the user 2026-11-25.
- 2026-11-26: backend answers. R13 was accepted with one change (backend ADR-060 D7: the payload, payee and reference are withheld once confirmed or cancelled), which the client and the mock now handle. That fix comes after the closed E02-T07, so it is recorded here and in `adr/INDEX.md`, since completed briefs are write-once. R14 was accepted (ADR-062): E02-T17 can start behind a mock. R15 was accepted with changes (ADR-063), and R17 was written for photo access, so E02-T18 waits. R16 was deferred (ADR-061), so E02-T19 is deferred.
- 2026-11-26: E02-T14 approved. Added E02-T20 (home category-row shift, found by E02-T14). Removed stale duplicates of the approved Epic 01 briefs from `tasks/active/` (E01-T01) and `tasks/backlog/` (E01-T02..T07); the approved copies are in `tasks/completed/`.
- 2026-11-26: E02-T20 approved (commit `52b52e2`).
- 2026-11-26: E02-T17 activated (brief written at activation). Added E02-T21 (loading-icon glyph shift, found during E02-T17). User decision: E02-T17 and E02-T18 may close on the provisional stall mock, like earlier Epic 02 tasks; see the stall-profile plan §5.
- 2026-11-27: E02-T17 approved on the provisional mock.
- 2026-11-27: R17 answered (backend ADR-064). E02-T18 activated on a provisional photo mock (E19-T15, E19-T16 not started). Backend E19-T04 is complete (approved 2026-11-26); checking the stall, cluster and listing mocks against it belongs to E02-T08.
- 2026-11-27: E02-T18 approved on the provisional photo mock.
- 2026-11-27: E02-T21 approved.
- 2026-11-27: E02-T08 not activated: backend E07-T18, E07-T19, E08-T15 not started, E07-T22 and E08-T17 in backlog, so J4–J6 cannot run against the real backend. Added E02-T22 (user decision) to align J1–J3 with the built E19-T02 and E19-T04 meanwhile.
- 2026-11-27: backend recheck. R18 answered by backend ADR-067 and R19 by backend ADR-066, both documentation of built responses; R20 not yet processed. Built since the last check: backend E07-T18 (payee account and `vietqr_direct`), E08-T18 (`productTitle` on order lines), E19-T14 (dine-in, delivery note), E19-T15 and E19-T16 (stall photos and the public rendition route). No Phase C task is unblocked: E02-T11 waits for E19-T11 (after E02-T25), E02-T12 for E15-T04, E15-T08, E08-T16, E02-T15 for E02-T28, E19-T12, and E02-T08 for E07-T19, E07-T22, E08-T15, E08-T17. Drift found against the built backend, proposed to the user as an alignment task like E02-T22 (not added): `todayHours` `"HH:mm:ss"` is dropped by `toStallProfile()` (ADR-067 D1); order lines show `title`, the variant title, instead of `productTitle` (ADR-066 D4); the E02-T18 photo mock is not yet compared with the built E19-T16 route.
- 2026-11-27: E02-T30 added by the user for the drift above, and activated (brief written at activation).
- 2026-11-27: E02-T30 approved. It found two further mock differences, not yet tasks: single-variant listings in the mock have `title: null`, but backend ADR-067 D4 makes every variant title non-blank, so a single-variant dish's cart and order line will show the merchant's variant title as an option; and the mock stall `stl_mock_sunview` is open overnight (18:00–02:00), which backend V057 forbids (`closing > opening`).
- 2026-11-27: second backend recheck. Built: backend E07-T19 (stall cart rules) and E07-T22 (cart fulfillment details). Not built: E08-T17 (activated in the backend during this check, uncommitted), E08-T15, E02-T25; R20 still unprocessed. E02-T08 stays in backlog. Drift found: the built cart refusals carry their reason only in the message and the log (`403 VALIDATION_ERROR`, `409 DOMAIN_CONFLICT`), so the checkout client's `hasCode` checks for `signInRequired`, `stallNotOperating` and `fulfillmentModeUnavailable` never match; R21 sent asking for an additive `reason` on the error entry. The interim client fallback is not yet a task.
- 2026-12-01: E02-T08 closed the two mock differences found by E02-T30. Every mock variant now has a title (a dish's only variant repeats the dish name), and lines hide a variant title that repeats the dish name (user decision). `stl_mock_sunview` now opens 17:00–23:30, because backend V057 forbids overnight hours.
- 2026-12-01: third backend recheck. Built: backend E08-T17, E08-T15, E07-T23, E08-T19, E09-T10, and the backend's phase 1 gate E19-T05 (approved 2026-12-01). E02-T25 is still not started, and R20 and R21 are still unprocessed. E02-T08 activated (user decision): web J1–J6, Mini App J1–J4. The R21 interim fallback is fixed inside the gate and stays provisional until R21 is answered (user decision).
- 2026-12-01: E02-T08 parked as blocked (checkpoint commit `450bfa9`). E02-T11 activated on the provisional stall mock (user decision), with its brief written at activation; backend E19-T11 is not started.
- 2026-12-01: E02-T11 approved: ADR-003 D6 delivered on both apps on the provisional stall mock (backend E19-T11, after E02-T25, not started).
- 2026-12-01: E02-T15 activated on a provisional mock of `POST /local-market/clusters/nearby` (user decision), with its brief written at activation; backend E02-T28 and E19-T12 are not started (ADR-054 accepted). R20 and R21 still unprocessed.
- 2026-12-01: E02-T15 approved with ADR-013. Before release, the `getLocation` API permission must be granted to the Mini App ID in the Zalo console; the real-device check goes with the E02-T08 device checks once backend E19-T12 is built.
- 2026-12-01 (autopilot): backend recheck unchanged (E02-T25, E19-T11, E02-T28, E19-T12, E15-T04/T08, E08-T16 not started; R20, R21 unprocessed). E02-T12 activated and approved on a provisional Web Push mock; R22 written. Open: E02-T08 (parked, host-only), E02-T19 (deferred by backend ADR-061).
