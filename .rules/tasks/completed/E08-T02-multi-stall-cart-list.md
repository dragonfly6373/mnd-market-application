# E08-T02 Multi-stall cart list (M-A)

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/08-multi-stall-chat-notifications.md](08-multi-stall-chat-notifications.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-025](../../adr/025-multi-stall-chat-notifications.md) D4, D5; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §5.1
- **Backend Contracts:** none for the list (each cart read by `GET /carts/{cartId}`); a small open-carts read request if no route lists them
- **Prerequisites:** Epic 07 complete; user decision 2026-12-03 (decision 24)
- **Status:** approved (autopilot run 20, 2026-12-03)

## Objective
Both apps: adding a product from another stall keeps existing carts; the cart page lists one card per stall with its own subtotal and own checkout button; the header cart count is the sum of quantities over all carts. Excludes batch checkout, price merging.

## Acceptance Criteria
- [x] Another stall's add keeps the first cart (no dialog).
- [x] One card per stall, own subtotal, own "Đặt hàng"; header count is the sum.
- [x] Empty, error states; web and Mini App at phone width.
- [x] Lint, deps, touched tests, build. No secrets or prices kept in client stores.

## Implementation Steps
- [x] Read the cited contract and the nearest owning code and test.
- [x] Implement the smallest slice and run focused validation.
- [x] Run the scoped gates (lint, check:deps, touched vitest files, build, `npx playwright test --list`); e2e is host only.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 20)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; vitest (shared-logic stores and carts, ui Cart, both apps' Cart, Checkout, Stall, app tests): 16 files, 127 tests passed, plus the new Mini App test (5 in its file); `yarn build` OK; `npx playwright test --list`: web 112, Mini App 46. Full suite: not run (scoped per testing plan). E2E host only: `apps/buyer-web/e2e/cart.spec.js` rewritten for two stalls (no dialog, header 3, then 4; a card per stall); not run here.
- **References Consulted:** ADR-025 D4, D5; ADR-001 D6; backend `CartController` (`GET /carts/current` needs a `storeId`; no route lists a buyer's carts).
- **Changes:** `cart-store.js` (`selectStall`; `startNewCart` and `needsStallSwitchConfirmation` removed), `carts.js` (`useAllCarts`; `useAddToCart` without the dialog), `Cart.jsx` (`stallSwitchConfirmOptions` removed), both `CartPage.jsx`, `StallPage.jsx`, `AppLayout.jsx` (count = sum), `_cart.scss` (`.cart-card`), tests, web e2e.
- **Blockers/Decisions:** R41 `MARKET-REQ-2026-12-03-open-carts-list.md` written (no route lists open carts). No provisional adapter: the list works from the local pointers and nothing visible needs the route, so the client makes no call to a route that does not exist. ASSUMPTION: the page title stays "Giỏ hàng" (not the cart page) so the navigation name and links stay the same.
- **Next:** E08-T05.

### 2026-12-03 (orchestrator, host evidence)
- **Verified:** PASSED on host e2e (scoped gate) at 8f31fbe (orchestrator, 2026-12-03): lint clean, vitest (changed) 725/725, build OK, buyer-web cart/chat/inbox 6/6, buyer-zalo-app chat/inbox 2/2 (`logs/host-gate-market-scoped-8f31fbe.log`). Full suite: not run (scoped per testing plan).
- **Lessons:** below the mobile breakpoint the account toggle shows only its icon, so open the menu with `page.getByRole('banner').locator('summary')`; the open account menu covers the page on desktop, so close it before acting and reopen it to check its link; a server-confirmed control (promotions opt-in) is clicked and awaited with `toBeChecked()`, never `check()` (70d60ce).

### 2026-12-04 (orchestrator, host evidence)
- **Verified:** Cart.test.jsx race fix PASSED on host at 5ff3bfc (orchestrator, 2026-12-04): lint clean, `Cart.test.jsx` 9/9, build OK, no changed e2e spec (`logs/host-gate-market-scoped-5ff3bfc.log`). Full suite: not run (scoped per testing plan).
