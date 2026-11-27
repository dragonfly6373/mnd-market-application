# E02-T10 My Orders and Buyer Status Wording (J7)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (local only, no remote push)
- **Parent Epic:** [Epic 02](../02-buyer-journey.md) Phase C; master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-003](../../adr/003-backend-storefront-contracts.md) D5 (status wording table, unknown value, stall by `storeId`, no cancel), D6 (contact instead of cancel); [ADR-004](../../adr/004-web-sign-in-session.md) D4, D5 (session in memory); [ADR-007](../../adr/007-payment-instructions-client.md) D1, D6 (the payment screen this links to); [SAD](../../specs/02-1_SAD_Storefront.md) §4 J7, §5.4, §7, §8, §9, §12
- **Backend Contracts:** built and approved:
  - backend **E08-T06-B** ([brief](../../backend-api/tasks/completed/E08-T06-B-buyer-order-reads.md), approved 2026-11-23, commit `1fc6a84`): `GET /me/orders?status=&page=&limit=` and `GET /me/orders/{orderId}` ([OMS SAD §14](../../backend-api/specs/02-6_SAD_Order_Management.md); backend ADR-048 D5, D6, D8);
  - backend **E19-T04** (approved 2026-11-26): `GET /local-market/stalls?storeId=` ([Local Market SAD §8](../../backend-api/specs/02-14_SAD_Local_Market.md); backend ADR-048 D9; `404` for a store that is not a stall);
  - backend **E07-T20** ([brief](../../backend-api/tasks/completed/E07-T20-checkout-completion-order.md)): the completion route that creates the orders.
  - Not built, stay provisional: the stall `note` on the buyer detail (E08-T17), `contact` (E19-T11, E02-T11).
  - Open: [MARKET-REQ-2026-11-27-buyer-order-response-keys](../../backend-api/input/MARKET-REQ-2026-11-27-buyer-order-response-keys.md) (R19, clarification: the JSON keys OMS SAD §14 leaves out).
- **Prerequisites:** E02-T05 (web sign-in), E02-T07 (`useOrder`, the payment screen), E02-T22 (stall profile aligned): all approved
- **Status:** approved (2026-11-27)

## Objective
In `packages/shared-logic`, `packages/ui` and `apps/buyer-web`, the buyer's orders:
- **`/orders`**: the signed-in buyer's orders, newest first, 20 per page with "load more" (`GET /me/orders?page=&limit=`). Each row: display ID, stall name, date, total, and the status in Vietnamese. A row opens the detail.
- **`/orders/:orderId`**: the order detail (`GET /me/orders/{orderId}`): status, stall name and location label (`GET /local-market/stalls?storeId=`), lines (title, quantity, unit price, line total), total, fulfillment mode, the buyer's own delivery address, and the order time. A VietQR order awaiting payment links to `/orders/:orderId/payment`. There is no cancel button; the screen tells the buyer to contact the stall (ADR-003 D5, D6).
- **The `buyerStatus` wording table** in `shared-logic`, keyed by the seven backend values, with "Đang xử lý" for an unknown value (logged as a warning in development only).
- **Entry points:** "Đơn hàng của tôi" in the signed-in account menu, and a link from the payment screen to the order.
- Signed out, or `401`/`403`: a sign-in prompt that returns to the same page (as the payment screen does). Unknown or another buyer's order (`404`): a not-found state. Empty list: an empty state with a way home.

**Excluded:** the Mini App screens (they need Zalo sign-in, E02-T09); the `status` filter (`meta.truncated` makes it partial, OMS SAD §14); cancellation (backend ADR-048 D8); Contact via Zalo (E02-T11); notifications (E02-T12); the stall's buyer `note` (E08-T17).

**Field names:** OMS SAD §14 lists the detail's fields by meaning, not by JSON key, and does not describe the list item, the line, or the address. E02-T07 took the detail keys it uses from the backend `BuyerOrderDetail` record. For this task: read the backend `Buyer*` response records as evidence of current behaviour (not as authority), read only fields the SAD lists, and send a `MARKET-REQ` clarification asking the backend to document the keys in OMS SAD §14.

## Acceptance Criteria
- [x] `toOrderSummary()` and the extended `toOrder()` keep only the listed fields. A merchant phone, staff identity, `metadata`, and anything else never reach the query cache (unit tests).
- [x] The wording table covers the seven values and the unknown fallback (unit tests); the development warning names the value only.
- [x] `/orders` and `/orders/:orderId` in `buyer-web`: loading, empty, error with retry, signed-out, `403`, and `404` states; paging by `meta`; the stall lookup's own `404` or failure still shows the order (the stall line is left out).
- [x] The buyer's address is shown only on their own order detail, kept only in the query cache, never logged or persisted (SAD §12); the order list query keys hold no personal data.
- [x] Phone width (360 px) and desktop, axe with no violations, no horizontal overflow, in `buyer-web` e2e; the Mini App unchanged (its e2e passes).
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and both apps' `test:e2e` pass.
- [x] No secret or personal data in code, bundles, logs, or storage; the field-name clarification sent and listed in `tasks/README.md`.

## Implementation Steps
- [x] Read OMS SAD §14, the E08-T06-B ledger, backend ADR-048 D5, D6, D9, and the backend `Buyer*` records (evidence); our `orders.js`, `orders.mock.js`, `stalls.js`, the payment page and their tests.
- [x] Hypothesis: the list and detail need only new adapters and a mock route; the payment screen's `useOrder` and cache key stay valid. Check: the payment page tests pass unchanged.
- [x] Shared logic: `fetchOrders`/`useOrders` (infinite), extended `toOrder` (lines, address, timestamps, `storeId`), `fetchStallByStore`/`useStallByStore`, the wording table; the mock list route and `?storeId=`.
- [x] UI and pages: `OrderList`, `OrderDetail` in `@mnd-market/ui`; the two routes, the menu entry, the payment-page link; unit and e2e tests.
- [x] Gates; SAD §4 J7, §5.4, §7, §9; the clarification request.

## Session Notes & Progress Ledger
### 2026-11-27 (staged)
- **Verified:** staged at the user's request ("Go ahead", 2026-11-27) after E02-T22 closed (commit `b9306af`). Backend E08-T06-B, E19-T04 and E07-T20 briefs are in the backend `tasks/completed/`.
- **Next:** activation.

### 2026-11-27 (Session 1)
- **Verified:** activated at the user's request. Prerequisites approved: E02-T05 (2026-11-24), E02-T07 (2026-11-25), E02-T22 (2026-11-27), in `tasks/completed/`. Backend E08-T06-B (approved 2026-11-23), E19-T04 (2026-11-26) and E07-T20 are in the backend `tasks/completed/`. Workspace clean on `main` after `b9306af`, apart from this brief and the epic link.
- **References Consulted:** OMS SAD §14; E08-T06-B brief and ledger; backend ADR-048 D5, D6, D8, D9; ADR-003 D5, D6; SAD §4 J7, §5.4, §7, §9; `orders.js`, `orders.mock.js`, `OrderPaymentPage.jsx`, `routes.jsx`, `AppLayout.jsx`.
- **Findings:** no status wording table exists yet; `toOrder()` keeps 7 fields for the payment screen; the mock serves only the detail route. SAD §9 rows "Checkout completion into an order" and "Buyer order list and detail" still say "not built" (E07-T20 and E08-T06-B are built): corrected in this task.
- **Changes:** brief staged and moved to `active/`; epic line links it.
- **Next:** after approval of the startup statement (wording table and the field-name approach), read the backend `Buyer*` records.

### 2026-11-27 (Session 2)
- **Verified:**
  - Startup approved by the user ("Approved", 2026-11-27): the wording table as proposed and the field-name approach (backend `Buyer*` records as evidence, plus R19).
  - Hypothesis held: after the shared-logic and mock changes, the payment page tests passed unchanged (`npx vitest run` in buyer-web, 56/56, before the new page tests were added).
  - Discriminating checks: with `useOrderCacheReset()` removed from the app shell, the sign-out test fails (an order query keeps data); restored, it passes. The first run also showed the click-to-navigate assertions racing the lazy route; they now wait for the location.
  - Gates: `yarn lint` ok; `yarn test` 46 files, 411/411 (from 386); `yarn check:deps` ok; `yarn build` ok (`OrdersPage` 0.86 kB, `OrderDetailPage` 1.43 kB gzip 0.79 kB, `order-states` 0.89 kB; the production bundle contains neither "Unknown buyerStatus" nor any mock order or phone); `buyer-web` `yarn test:e2e` 62/62 (58 + `orders.spec.js` × 2 projects); `buyer-zalo-app` `yarn test:e2e` 16/16 (unchanged).
  - Browser: phone-360 and desktop screenshots of the list and the detail; no horizontal overflow, axe clean, including with the account menu open at 360 px. The only console error allowed in `orders.spec.js` is the expected `404` of `GET /local-market/stalls?storeId=st_mock_closed`.
- **References Consulted:** OMS SAD §14; backend `MyOrderController`, `BuyerOrderListItem`, `BuyerOrderDetail`, `BuyerOrderLine`, `BuyerOrderAddress`, `BuyerOrderPage`, `PaginationMetadata` (evidence: `page` from 0, default `limit` 20, BigDecimal amounts and quantity, the address includes name and phone); backend ADR-058 D3 (`address_1` = block, `address_2` = unit); Local Market SAD §8 (`?storeId=` returns the same profile, `404` for a non-stall); ADR-003 D5, D6; SAD §4, §5.4, §7, §9, §12.
- **Changes:**
  - `shared-logic`: `toOrder()` extended (`storeId`, `lines`, `deliveryAddress {block, unit}`, `createdAt`, `canceledAt`); `toOrderSummary`, `fetchOrdersPage`, `useOrders` (infinite, `orderKeys.list({})`), `useOrderList`, `useOrderDetail`, `useOrderCacheReset`; `BuyerStatus`, `buyerStatusLabel`, `isKnownBuyerStatus`, `UNKNOWN_BUYER_STATUS_LABEL`; `stallByStoreKey`, `fetchStallByStore`; `formatMarketDateTime`. Mocks: `GET /me/orders`, 22 seeded past orders, lines and address on the detail (with a fictional name and phone that must never be read), `GET /local-market/stalls?storeId=`; the cart mock passes lines and address to the order book.
  - `ui`: `OrderStatus`, `OrderList`, `OrderDetail`, `_orders.scss`.
  - `buyer-web`: `/orders` (`OrdersPage`), `/orders/:orderId` (`OrderDetailPage`), `order-states.jsx` (shared sign-in and not-found states, now also used by the payment page), `useUnknownStatusWarning` (development only, once per value, the value only), "Đơn hàng của tôi" in the account menu (closes after the choice), "Xem chi tiết đơn hàng" on the payment screen, `useOrderCacheReset()` in the app shell.
  - Tests: `orders.test.js` (+7), `utils.test.js` (+2), ui `Orders.test.jsx` (6), buyer-web `Orders.test.jsx` (10), `e2e/orders.spec.js` (2 × 2 projects).
  - Docs: SAD §4 J7, §5.4 (orders, list, session change, mocks), §7 (wording), §9 (E07-T20 and E08-T06-B built), §12 (the buyer's order address); `tasks/README.md` R19; ADR INDEX (ADR-003 D5 status). Backend input: R19 (new file).
- **Blockers/Decisions:**
  - **Added beyond the brief (privacy):** no query was cleared on sign-out before this task. With the address now in the order cache, a second buyer signing in on the same tab could have seen the first buyer's orders while the list refetched. `useOrderCacheReset()` removes every `order` query when the token changes or ends.
  - The address's name, phone, company and city are not read (data minimisation); only block and unit are shown, as the checkout collects them.
  - The list's stall names cost one lookup per distinct store (five minutes fresh), not per order.
  - R19 waits for the backend's answer; if a key differs, only the adapters and the mock change.
- **Next:** user review.

### 2026-11-27 (Close)
- **Verified:** approved by the user ("Approve", 2026-11-27), including the order-cache reset added beyond the brief and reading only block and unit from the address.
- **Changes:** brief moved to `tasks/completed/`; Epic 02 and plan lines ticked; ADR INDEX status for ADR-003 D5 updated.
- **Next:** none for this task. R19 waits for the backend's answer; apply it to the order adapters and mock when it arrives.
