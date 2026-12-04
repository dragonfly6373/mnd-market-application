# ADR-032: A Stall's Self-Delivery Fee on the Cart, Checkout and Order

**Status:** APPROVED (autopilot, 2026-12-04, run 31). The feature is the user's decision S3a (2026-12-04, backend ADR-093); the client design below is autopilot's.
**Date:** 2026-12-04
**Supersedes:** nothing. No earlier ADR fixed the fee at 0 (ADR-006 only says the totals come from the backend; the mocks sent `shippingSubtotal: 0`, which is now replaced).
**Backend records relied on:** backend ADR-093 and store note `STORE-NOTE-2026-12-04-stall-self-delivery-fee.md` (store-api run 44, E07-T32, merged at store `4a4e9e09`): `fulfillment.fee` on the cart read and on `PUT /carts/{cartId}/fulfillment`; `totals.shippingSubtotal` / `shippingTotal` carry it for `SELF_DELIVERY`; `totals.total` includes it (VAT-inclusive); the buyer order's `totals.shippingTotal` carries it. The fee is **not** on the public stall profile in this slice (no backend request needed yet).

## 1. Decisions

| # | Decision |
|---|---|
| D1 | **Display.** The fee appears only after the buyer picks "Giao tận nơi" and the cart has it saved: next to the choice ("Phí giao hàng: 10.000 ₫." or "Miễn phí"), in the checkout summary, and as its own row "Phí giao hàng" in the cart totals (shown for `SELF_DELIVERY` only; 0 reads "Miễn phí"). Pickup shows no fee row. |
| D2 | **Totals.** The grand total is the server's `totals.total`; the client never adds the fee. `toTotals` adds `shipping` (`shippingTotal`, else `shippingSubtotal`, else 0) and `toCart` adds `fulfillment.fee` (0 when absent) for display only. |
| D3 | **The unseen fee.** The fee is known only after the mode is saved, and a stall may change it mid-cart. `placeOrder` takes `shown { fee, total }` (what the buyer saw). If the fee returned by the `PUT` differs from `shown.fee`, or the prepare total differs from `shown.total` (cash only; with wallet credit the totals are net and the hold may move), checkout stops before completion, the cart is re-read, and the existing "Giỏ hàng cần cập nhật" notice shows (`CheckoutProblem.CART_CHANGED`). The buyer sees the new total and presses "Đặt hàng" again. A first pick of delivery at a stall with a fee therefore asks for one confirmation. **ASSUMPTION:** one extra tap is preferred over charging an unseen fee. |
| D4 | **Order.** `toOrder` reads `shippingTotal`; the order detail shows "Phí giao hàng" above the total only when it is above 0. |
| D5 | **Mocks.** The cart mock gives `st_mock_dessert` a 10,000 VND fee (a stall outside the existing e2e delivery flows); other stalls deliver free. The fee is kept out of the stall-profile mock. |

## 2. Deferred and rejected

- **Deferred:** the fee on the public stall profile and the listing card (ask the backend when wanted); a stall-staff screen for `selfDeliveryFee` (merchant screens are `mnd-admin-webapp`).
- **Rejected:** computing any part of the total on the client (ADR-001 D5).

## 3. Tasks authorized

E02-T40 (this run).
