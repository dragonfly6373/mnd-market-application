# ADR-011: Checkout Offers Only the Cart's Payment Methods

**Status:** APPROVED (2026-11-27). The user chose D1 ("only the cart's list") on 2026-11-27, during E02-T23, and approved this record with the task review the same day.
**Date:** 2026-11-27
**Scope:** The payment methods that the `buyer-web` checkout (J5) offers, and how it reports a method that the backend refuses. Supersedes in part [ADR-006](006-checkout-client-flow.md) D3 (the fallback "until answered, `cod` and `vietqr_direct`"), and refines ADR-006 D6 and D8 for that refusal.
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J5, §5.4, §7, §9
**Related ADRs:** [ADR-005](005-cart-client-contract.md) D3; [ADR-006](006-checkout-client-flow.md) D3, D6, D8
**Backend records relied on:** [Cart SAD](../backend-api/specs/02-5_SAD_Cart_Checkout_Management.md) §14 (backend E07-T21, built and approved 2026-11-24); [backend ADR-056](../backend-api/adr/056-cart-read-lines-totals.md) D4, D5; [backend ADR-058](../backend-api/adr/058-stall-checkout-details-on-cart.md) D6 (not built)
**Task:** [E02-T23](../tasks/completed/E02-T23-align-built-cart-read.md)

---

## 1. Problem

ADR-006 D3 offers the cart's `paymentMethods`, and, "until answered", `cod` and `vietqr_direct`. The client applied that fallback whenever the list was empty (`offeredPaymentMethods`, `DEFAULT_PAYMENT_METHODS`).

Facts checked on 2026-11-27 against the backend documentation:

- **The list is built.** The cart read always returns `paymentMethods`: the region's enabled providers that payment confirms, in the region's order, from the same resolver that checkout uses (Cart SAD §14; backend ADR-056 D4). A completed cart returns `[]` (D5).
- **Checkout refuses any other provider.** `POST /carts/{cartId}/checkout` answers `409` for a provider outside that list (`INFO checkout.rejected reason=providerNotOffered`; user decision in backend E07-T21, 2026-11-24). Cart SAD §14 names the reason only in the log; the response has no code of its own documented, so it looks like the other `409`s that ADR-006 D6 resets.
- **Not built yet:** the stall narrowing to `cod` then `vietqr_direct` when the store has a live payee account (backend ADR-058 D6, E07-T22).

With the fallback, an empty list offered two methods that checkout refuses. The buyer chose one, the client reset and prepared again, and the buyer saw only "Giỏ hàng cần cập nhật".

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | Methods offered | **Exactly the cart's `paymentMethods`, in the backend's order** (user, 2026-11-27), limited to the ones the client can show (`cod`, `vietqr_direct`). No fallback. When the list is empty, the "Thanh toán" group says "Gian hàng chưa nhận thanh toán lúc này. Vui lòng quay lại sau." and the "Đặt hàng" button is disabled (and styled unavailable). Nothing else changes: nothing is pre-selected, and the choice still travels through sign-in (ADR-006 D3). |
| D2 | A refused method | When preparing checkout gives a `409` with no code of its own, the client already reads the cart (ADR-006 D6, corrected for backend ADR-058). If the totals are complete and the chosen provider is **not** in the cart's `paymentMethods`, the result is `invalid` with `providerId`: "Gian hàng không còn nhận cách thanh toán này. Chọn cách khác." There is no reset. The cart query is refreshed after the submit (ADR-006 D7's invalidation), so the form then offers the current list. |

## 3. Deferred or Rejected

- **Keeping the fallback** (the other option offered on 2026-11-27). Rejected: with the read built, it only offers methods that checkout refuses.
- **A backend code for the refusal.** Not requested: the cart read already tells the client why, and a clarification can follow if the backend adds one.

## 4. Consequences

- `offeredPaymentMethods(cart)` returns `cart.paymentMethods` (or `[]`); `DEFAULT_PAYMENT_METHODS` is removed from `@mnd-market/shared-logic`. `toCheckoutDetails` treats a missing list as empty.
- `CheckoutForm` shows the D1 message and disables the submit when `paymentMethods` is empty.
- The cart mock lists `paymentMethods` per mock instance (`createStorefrontMockFetch({ paymentMethods })`, default `cod`, `vietqr_direct`) and refuses another provider with `409 DOMAIN_CONFLICT`, as the built backend's checkout does.
- The Mini App checkout (E02-T09) follows D1 and D2.
- Delivered by E02-T23.
