# ADR-006: Web Checkout Keeps the Buyer's Details on the Backend Cart, Then Prepares and Completes

**Status:** APPROVED (2026-11-24). The user answered the three activation questions of E02-T06 on 2026-11-24 (checkout details, payment methods, buyer phone), and approved this record as written the same day.
**Date:** 2026-11-24
**Scope:** The `buyer-web` checkout (J5): the screen, where the buyer's fulfillment choice, address, and note live (including across the sign-in redirect), the payment method, the call sequence and its retries, and what happens after the order exists. The Mini App checkout stays with E02-T09.
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J5, §7, §12
**Related ADRs:** [ADR-001](001-storefront-architecture.md) D5, D8; [ADR-003](003-backend-storefront-contracts.md) D4, D5; [ADR-004](004-web-sign-in-session.md); [ADR-005](005-cart-client-contract.md)
**Backend records relied on:** [Cart SAD](../backend-api/specs/02-5_SAD_Cart_Checkout_Management.md) §9, §12, §13; backend E07-T20 (built), E07-T18 and E07-T19 (approved, not built); [backend ADR-048](../backend-api/adr/048-market-buyer-storefront-client.md) D5, D7, D11; [backend ADR-047](../backend-api/adr/047-local-market-residential-mvp.md) D7, D9

---

## 1. Problem

SAD §4 J5 lists what checkout collects: a fulfillment mode, a cluster delivery address (block and unit) or pickup, a payment method (`cod`, `vietqr_direct`), and a note. A stall refuses a guest cart with `403 signInRequired`, after which the buyer signs in and returns.

Facts checked on 2026-11-24 (Cart SAD; backend source read-only):

- **Built:**
  - `POST /carts/{cartId}/checkout` `{providerId}` returns the checkout snapshot with the payment session. Preparing twice with the same total and provider reuses the same session; a changed total or provider is `409`, and `POST …/checkout/reset` starts over.
  - `POST …/checkout/complete` `{sessionId}` authorizes an offline session (`cod`, and `vietqr_direct` with E07-T18) and creates the order in one transaction. It returns `{cartId, orderId, operationId, orderStatus, currencyCode, replayed}`, and a repeat returns the same order with `replayed: true` (E07-T20). The separate `…/checkout/authorize` call is therefore not needed.
  - Provider `cod`.
- **Not built:** `vietqr_direct` (E07-T18); the stall rules (only `cod` and `vietqr_direct`; `409 stallNotOperating`; `403 signInRequired`) (E07-T19).
- **No contract** sets the fulfillment mode, the address, or the note on a cart, and none lists the offered payment methods. Requested as **R12** (`MARKET-REQ-2026-11-24-stall-checkout-details.md`).
- ADR-004: the sign-in redirect reloads the page, and the session lives in memory. ADR-005: guest carts are claimed at sign-in. SAD §12: no personal data in browser storage.

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | Screens | `buyer-web` gets `/checkout` for the current stall's cart, reached from "Đặt hàng" on `/cart`. It shows a short order summary from the cart read, then the form: "Cách nhận món" (the stall's modes: "Giao tận nơi" or "Tự đến lấy tại <location label>"); for delivery, "Block" and "Căn hộ" (both required); "Ghi chú cho gian hàng" (optional); and "Thanh toán". The Mini App shows no "Đặt hàng" until E02-T09. |
| D2 | Where the details live | **On the backend cart, through R12** (user, 2026-11-24), behind a provisional mock until the backend answers. The form saves them (`PUT /carts/{cartId}/fulfillment`) before preparing checkout, and pre-fills from the cart read. So they survive the sign-in redirect without any browser storage. Until submission they stay in form state; after it, they are in the in-memory query cache only. They are never logged. |
| D3 | Payment methods | **The cart's `paymentMethods` from R12; until answered, `cod` ("Tiền mặt khi nhận hàng") and `vietqr_direct` ("Chuyển khoản VietQR")** (user, 2026-11-24), in that order, with nothing pre-selected. The choice is not personal data: it travels through sign-in in the return path (`/checkout?payment=cod`). A backend refusal is shown by its code. |
| D4 | Buyer phone or name | **Not collected** (user, 2026-11-24). R12 asks the backend whether self-delivery needs one. Adding it would need its own decision and a SAD §12 review. |
| D5 | Sign-in | Reactive, so the backend stays the authority. On submit, the details are saved, then checkout is prepared. A `403 signInRequired` sends the buyer to `signInPath('/checkout?payment=<choice>')` with the notice "Đăng nhập để đặt món". After sign-in, ADR-005 D5 claims the cart, and `/checkout` opens on the claimed cart with the saved details and the payment choice. The buyer confirms again; nothing is submitted automatically. |
| D6 | Call sequence and retries | Submit is disabled while it runs, and runs once at a time. The order: save the details (R12) → `POST …/checkout {providerId}` → `POST …/checkout/complete {sessionId}`. A `409` caused by a changed total or provider after an earlier attempt resets once (`…/checkout/reset`) and prepares again. A network failure during completion retries completion with the **same session**, so a repeat cannot create a second order (E07-T20 replay). Any other failure stops and is shown. |
| D7 | After the order | The stall's cart entry is forgotten (the cart is completed), the cart queries are invalidated, and the buyer lands on `/orders/{orderId}/payment` (E02-T07's screen). Until E02-T07, that screen confirms the order and its ID. |
| D8 | Errors | Backend field errors are shown under their field (`mode`, `address.block`, `address.unit`, `note`, `providerId`). By code: `signInRequired` (D5), `stallNotOperating` ("Gian hàng chưa mở bán"), incomplete totals (`409` with `incompleteReasons`: "Giỏ hàng cần cập nhật", back to the cart), and `fulfillmentRequired`. Otherwise by kind. |

## 3. Deferred or Rejected

- **Deferred:** the Mini App checkout (E02-T09); a recipient phone or name (D4, pending the backend's answer); choosing a block from a list (R12 question 3); resuming a completion after a reload in the middle of it (the cart read then shows the cart completed, and the buyer finds the order in E02-T10).
- **Rejected:**
  - Keeping the address or note in `sessionStorage` or `localStorage` across the redirect (SAD §12).
  - Submitting automatically after sign-in.
  - Asking for sign-in before the backend refuses (the backend owns the rule, ADR-048 D7).
  - Calling `…/checkout/authorize` separately (completion already authorizes).

## 4. Consequences

- **E02-T06** delivers D1–D8 on `buyer-web` against the built checkout and completion routes, with R12 (details, offered methods), E07-T19 (`signInRequired`, `stallNotOperating`), and `vietqr_direct` provisional in the cart mock.
- **E02-T07** builds on `/orders/{orderId}/payment`.
- **SAD:** §4 J5 and the route list, §5.4 (the checkout API), §7, §9 (R12), §12 (the address and note).
- Task IDs: E02-T06.
