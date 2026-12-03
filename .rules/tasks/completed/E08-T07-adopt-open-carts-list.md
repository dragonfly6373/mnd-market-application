# E08-T07 Adopt the built open carts list (R41)

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/08-multi-stall-chat-notifications.md](../08-multi-stall-chat-notifications.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-027](../../adr/027-open-carts-list.md) D1–D4; [ADR-025](../../adr/025-multi-stall-chat-notifications.md) D4; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §5.1
- **Backend Contracts:** R41 answer `MARKET-REQ-2026-12-03-open-carts-list.ANSWER.md` (backend E21-T04, `ff4dc0e5`)
- **Prerequisites:** E08-T02 approved; backend E21-T04 built
- **Status:** approved (autopilot run 21, 2026-12-03)

## Objective
Both apps restore a signed-in buyer's open carts from `GET /me/carts` on a device with no pointer, and use the list as the header count fallback. Excludes any display of list data other than the count.

## Acceptance Criteria
- [x] The list is read only when signed in; a guest never calls it (`carts.test.js`).
- [x] A listed cart with no local pointer is restored through its stall; the current stall is unchanged (`carts.test.js`, both apps' `Cart.test.jsx`).
- [x] A cart the buyer finished is not revived by a stale list (`carts.test.js`).
- [x] The mock follows the built route; the header count is the sum of quantities.
- [x] Lint, check:deps, scoped vitest, build, e2e listing. Host e2e: not run (host only).
- [x] No secrets or personal data stored or logged (a restored pointer has no guest token).

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 21)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; vitest (shared-logic carts and stores, both apps' src): 342 of 343 passed, one failure in `Cart.test.jsx` "lists one card per stall" (a flake under two parallel workers: it also fails 1 run in 4 with these changes stashed, passes alone); `yarn build` OK; `playwright test --list`: web 116, Mini App 48. Full suite: not run (scoped per testing plan). E2E host only; no new e2e spec.
- **References Consulted:** the R41 answer; `useAllCarts`, `cart-store`, `fetchStallByStore`.
- **Changes:** `carts.js` (`toOpenCart`, `fetchOpenCarts`, `useRestoreOpenCarts`, `useAllCarts` count), `cart-store.js` (`restoreCart`), `mocks/carts.mock.js` (`GET /me/carts`), `index.js`, both `AppLayout.jsx`, tests, SAD, ADR-027, indexes, epic, README.
- **Blockers/Decisions:** first design restored inside `useAllCarts` and revived a cart completed at checkout from the stale cached list (6 app tests failed); moved to the once-per-shell hook with a handled set (lesson). Backend ASSUMPTION `itemCount` needs user confirmation.
- **Next:** align the inbox client with the final backend ADR-085 details.

### 2026-12-04 (orchestrator, host evidence)
- **Verified:** PASSED on host full gate at 8fc2cf7 (orchestrator, 2026-12-04): lint clean, vitest 954/954, build OK, buyer-web e2e 116/116, buyer-zalo-app e2e 48/48 (`logs/host-gate-market-full-8fc2cf7.log`).
