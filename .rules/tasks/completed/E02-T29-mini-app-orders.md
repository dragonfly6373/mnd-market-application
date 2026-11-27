# E02-T29 My Orders in the Zalo Mini App (J7 in Zalo)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (local only, no remote push)
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-003](../../adr/003-backend-storefront-contracts.md) D5 (order screens, `buyerStatus` wording, no cancel; its Mini App part); [ADR-012](../../adr/012-zalo-mini-app-sign-in.md) D1 (the account bar); [ADR-007](../../adr/007-payment-instructions-client.md) D8; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J6, J7, §5.4 (orders), §7 (status wording), §12 (the buyer's order address)
- **Backend Contracts:** built: `GET /me/orders?page=&limit=` and `GET /me/orders/{orderId}` (backend **E08-T06-B**, OMS SAD §14; a session only), `GET /local-market/stalls?storeId=` (backend **E19-T04**). Open: **R19** `MARKET-REQ-2026-11-27-buyer-order-response-keys.md` (the response keys; clarification, pending), **R20** (the Zalo session bearer, pending), and the Zalo sign-in route itself (backend E02-T25, not built; provisional since E02-T09).
- **Prerequisites:** E02-T10 (web orders; shared `useOrderList`, `useOrderDetail`, `useOrderCacheReset`, `OrderList`, `OrderDetail`) and E02-T09 (Mini App sign-in, checkout and payment): approved 2026-11-27.
- **Status:** approved (2026-11-27)

## Objective
Bring the buyer's orders to the Mini App with the shared code from E02-T10, so a Zalo buyer can find an order again after paying:
- `/orders` ("Đơn hàng của tôi") and `/orders/:orderId` in `apps/buyer-zalo-app`, with the shared `useOrderList`/`useOrderDetail` and `OrderList`/`OrderDetail`, and the sign-in, not-found and error states of the web pages;
- "Đơn hàng của tôi" in the account bar's menu (ADR-012 D1), and the order cache dropped when the session changes (`useOrderCacheReset` in the shell);
- links between the order detail and its payment screen ("Xem thông tin chuyển khoản" and "Xem chi tiết đơn hàng"), as on the web;
- the development-only warning for an unknown `buyerStatus`, as on the web (shared-logic does not read `import.meta.env`, so the hook stays in the app).

**Excluded:** contacting the stall (E02-T11); notifications; any change to the order contract or the shared order code beyond what the Mini App needs; the web pages.

## Acceptance Criteria
- [x] A signed-in buyer opens "Đơn hàng của tôi" from the account bar, sees the list (newest first, "Xem thêm"), opens an order, and reaches its payment screen and back; a signed-out buyer is asked to sign in and comes back.
- [x] Not-found, error with retry, empty, and a failed stall lookup are handled as on the web; an unknown status reads "Đang xử lý".
- [x] The buyer's address stays only in the query cache and is dropped at sign-out; nothing about orders is stored, logged, or put in a URL beyond the order ID.
- [x] Unit tests for the Mini App pages; Mini App e2e at 360 px with axe and no overflow; `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, both apps' `test:e2e`.
- [x] SAD J7 and §5 updated; the ADR-003 D5 status in the ADR index.

## Implementation Steps
- [x] Read the E02-T10 brief and ledger, the web `OrdersPage`, `OrderDetailPage`, `order-states.jsx`, `use-unknown-status-warning.js`, `AppLayout` menu and their tests; the Mini App shell, `order-states.jsx` and `OrderPaymentPage`.
- [x] Hypothesis: the pages carry over like checkout and payment did in E02-T09 (page glue per app, shared hooks and components). Check: the Mini App test of the list and detail passes without changing shared code.
- [x] Implement, test first; then the gates, SAD and index.

## Session Notes & Progress Ledger
### 2026-11-27 (written and activated)
- **Verified:** requested by the user ("write brief for mini app orders task", 2026-11-27) after E02-T09 closed (commit `ebccba4`). E02-T10 and E02-T09 are in `tasks/completed/`. Backend E08-T06-B and E19-T04 are built (as recorded in E02-T10). Workspace clean on `main` before this brief.
- **Numbering:** E02-T24 to E02-T28 are skipped because backend tasks with those IDs (E02-T24 to E02-T28) are cited throughout our records, sometimes without the "backend" prefix.
- **References Consulted:** the ADR index (ADR-003 D5 row: "E02-T09 brings only the payment screen to the Mini App, so its order list and detail need a later task"); the web app's routes and `AppLayout` (`useOrderCacheReset`).
- **Changes:** this brief; the epic and plan lines; the ADR index note on ADR-003 D5.
- **Next:** after approval of the startup statement, step 1.

### 2026-11-27 (Session 1, implementation; ready for review)
- **Decision:** the user approved the startup statement ("Approve").
- **Hypothesis confirmed:** the pages carried over with no change to `packages/` (`git diff --stat -- packages` empty).
- **Changes (`apps/buyer-zalo-app`):** `pages/OrdersPage.jsx`, `pages/OrderDetailPage.jsx` (the web's, without the page-title hook); `app/use-unknown-status-warning.js` (copy of the web hook; shared-logic reads no `import.meta.env`); `pages/order-states.jsx` gains `orderPath`; `OrderPaymentPage.jsx` gains "Xem chi tiết đơn hàng"; routes `orders`, `orders/:orderId`; `AppLayout.jsx` "Đơn hàng của tôi" in the account menu and `useOrderCacheReset()`; styles. Tests: `pages/Orders.test.jsx` (8, all failing before the pages existed); `Checkout.test.jsx` now expects the order-detail link; `e2e/orders.spec.js` (sign in with Zalo → account bar → list of 20 → "Xem thêm" to 24 → order #1001 → sign-out drops it; axe and no overflow at 360 px). The expected `404` for `st_mock_closed` is matched by its request URL, since Chromium's message names only the status here.
- **Records:** SAD J6 and J7 (Mini App cells); ADR index (ADR-003 D5 row, Last Updated); epic line.
- **Verified:** Mini App `npx vitest run` 37/37; `yarn lint` OK; `yarn test` 50 files, 448/448; `yarn check:deps` OK; `yarn build` OK; `yarn test:e2e` web 64/64, Mini App 20/20. Screenshots `orders.png`, `order-detail.png` checked. No `order_mock`, `dev_mock`, `zat_`, `ses_mock`, or `__zaloStandIn` in `buyer-web/dist` or `buyer-zalo-app/www`.
- **Blockers/Decisions:** none new; R19 and R20 still pending, and the real Zalo sign-in waits for backend E02-T25 (E02-T08).
- **Next:** user review of E02-T29.

### 2026-11-27 (Session 2, closure)
- **Verified:** the user approved E02-T29 ("Approve", 2026-11-27).
- **Changes:** status `approved`; brief moved to `tasks/completed/`; epic and plan lines ticked; ADR index (ADR-003 D5 row, Last Updated); `tasks/README.md` Last Updated.
- **Next:** commit on the user's request.
