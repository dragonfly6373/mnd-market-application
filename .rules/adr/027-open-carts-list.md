# ADR-027: Adopt the Built Open Carts List (R41)

**Status:** APPROVED (autopilot, 2026-12-03, run 21). Amends [ADR-025](025-multi-stall-chat-notifications.md) D4 (where the carts of a signed-in buyer come from); decides no policy.
**Date:** 2026-12-03
**Backend records relied on** (`/mnd-store-api` `sandbox/main` at `ff4dc0e5`): `MARKET-REQ-2026-12-03-open-carts-list.ANSWER.md`: "`GET /me/carts` … `[{id, storeId, itemCount, updatedAt}]`: open (not completed, not deleted) carts of every customer linked to the buyer, newest update first, at most one per store … No lines or totals: read each with `GET /carts/{cartId}`." Signed-in buyers only (`401` no token, `403` API key); no profile → `200 []`.

## 1. Decisions

| # | Decision |
|---|---|
| D1 | `GET /me/carts` is read when signed in. The local pointers (`cartsByStall`) stay the cache and the only list for a guest (a guest cart is never listed; it is claimed on sign-in, ADR-005 D5). |
| D2 | `useRestoreOpenCarts` (once per app shell) reads the list afresh and, for a cart with no local pointer, finds its stall by `GET /local-market/stalls?storeId=` and records the pointer without changing the current stall (`restoreCart`). A stall that already has a local cart keeps it. A cart is restored at most once per shell session, so a cart the buyer finished or removed is never brought back by a stale list. A stall that cannot be found is skipped. |
| D3 | The header count stays the sum of quantities of the carts read; a cart not read yet counts the list's `itemCount` (the sum of live line quantities, a backend ASSUMPTION). Prices are never added across stalls. |
| D4 | Lines and totals are always read per cart from `GET /carts/{cartId}`; the list is never shown as data. |

## 2. Deferred
- Choosing between a local and a listed cart of the same store (the local one wins; the backend lists only the newest).
- ASSUMPTION (backend, needs user confirmation): `itemCount` is the sum of line quantities; `updatedAt` is the cart row's last update.

## 3. Delivered by
E08-T07.
