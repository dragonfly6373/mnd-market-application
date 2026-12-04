# E13-T01 Return status in the order list

## Metadata
- **Owner:** not assigned and autopilot agent (run 37)
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D1 (amends ADR-029 §2); ADR-029 D5, D7; Storefront SAD §4 J7
- **Backend Contracts:** built `GET /me/orders/{orderId}/returns` (backend note `2026-12-04-order-returns-routes.md`); no request
- **Prerequisites:** Epics 09 and 12 (complete)
- **Status:** approved (autopilot, 2026-12-04)

## Objective
A completed order's row in "Đơn hàng của tôi" shows its returns ("Yêu cầu trả hàng #n" and the status), in both apps. Exclusions: a store-side summary (Q2), notifications.

## Acceptance Criteria
- [x] A completed row shows each return with its number and status badge; a row without a return, or an order that is not completed, shows nothing and reads nothing (unit: `Orders.test.jsx` of both apps, `Returns.test.jsx`, `Orders.test.jsx` of the UI).
- [x] A failed read of one row shows nothing and leaves the row usable (`retry: false`, no error state in the row).
- [x] Both apps; phone width and axe covered by the stubbed spec `order list: a completed order shows its return and the status` (desktop and phone-360, buyer-web; phone-360, Mini App), run host only.
- [x] Gates: lint, check:deps, scoped vitest, build, `playwright test --list`.
- [x] No personal data stored or logged: returns live in the query cache only (ADR-029 D7).

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 37)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`) 98 passed (7 files: `Returns`, `Orders` (UI and both apps), `OrderReturns`, `shared-logic/orders`); `playwright test --list` buyer-web `returns.spec.js` 6, Mini App 3. e2e not run (host only). Full suite: not run (scoped per testing plan).
- **References Consulted:** backend `OrderReturnController`, `BuyerOrderListItem`; `useOrderReturns`.
- **Changes:** `useOrderReturnList` (shared-logic), `OrderReturnBadges`, `OrderList` prop `renderRowExtra`, both `OrdersPage.jsx`, styles `_orders.scss`, specs.
- **Blockers/Decisions:** CONFIRMED by user decision 2026-12-04: one cached read per completed row (Q2 in ADR-035); canceled returns are listed too.
- **Next:** host e2e.

### 2026-12-04 (host gate, run 38)
- **Verified:** orchestrator host scoped gate at `5dfc951`: lint, vitest 581/581, build, buyer-web e2e 14/14, buyer-zalo-app e2e 7/7 (`logs/host-gate-market-scoped-5dfc951.log`, exit=0). Full suite: not run (scoped per testing plan).
