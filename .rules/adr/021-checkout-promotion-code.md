# ADR-021: Promotion Code at Checkout

**Status:** APPROVED (autopilot, 2026-12-03). The backend decisions it follows are the user's (backend ADR-079 D1–D4, 2026-12-03) and autopilot's (backend ADR-081, with ASSUMPTIONs); the client choices below are autopilot design choices, and the buyer-facing wording is confirmed by user decision 2026-12-03 (E).
**Date:** 2026-12-03
**Scope:** How both apps let a buyer enter, replace and remove a promotion code on the cart and the checkout summary, show the discount, and handle a code that stops applying or is used up first. Resolves the proposal of [ADR-020](020-survey-reward-code-client.md) §3 (ADR-020 stays as written; this ADR replaces its D5 "no checkout change").
**Backend records relied on** (read in the backend `sandbox/main` code and ADRs, merged at backend `f9251adb`): backend ADR-081 D1–D5 (E07-T27): `PUT /carts/{cartId}/promotion-code` `{code}` and `DELETE /carts/{cartId}/promotion-code`, both answering `{code, applied, totals}` with `totals` = `CartTotalsResponse` of `POST /carts/{cartId}/recalculate`; same access as the other cart routes; `CartController.applyPromotionCode`, `CartPromotionCodeResponse`, `ApplyPromotionCodeRequest`; one code per cart (a new `PUT` replaces it); exact match after trimming, at most 64 characters; the code is checked again at every recalculation; refusals carry `errors[0].reason`: `promotionCodeNotFound` (400), `promotionUsageLimitReached`, `promotionNotActive`, `promotionBudgetReached`, `betterDiscountApplied`, `promotionNotApplicable` (409), a blank or over-long code is a plain 400. Backend ADR-079 D1–D6 (E05-T12): the use is reserved at order placement; a limit reached between cart and placement refuses completion with `409` `promotionUsageLimitReached` and the order is not created; a cancel before completion gives the use back, a refund does not. The notice `MARKET-NOTICE-2026-12-03-cart-promotion-codes.md` (in `/contracts/backend-requests/processed/`).
**Backend requests:** none. Known backend limits are designed around (D2, D4); nothing blocks.
**Tasks:** [E04-T07](../tasks/completed/E04-T07-checkout-promotion-code.md)

---

## 1. Decisions

| # | Decision | Detail |
|---|---|---|
| D1 | One shared `promotions` module, one shared control | `shared-logic/promotions` holds the routes, the refusal copy, the state and the hook `usePromotionCode(entry, cart)`; `ui/PromotionCode` is the presentational field. Both apps render it on the cart page (under the lines) and on the checkout summary. The client sends the code only, never an amount (ADR-001 D5); the discount line and total come from the backend. |
| D2 | The code is kept client-side per cart ID, in memory only | The cart read does not return the stored code, so the `PUT` answer's code is kept in `usePromotionStore` (`codeByCart`), never persisted, logged, or put in a URL (as ADR-020 D4). A full page reload (the web sign-in redirect) forgets it: the discount line still shows from the read, the buyer can enter a code again (a new `PUT` replaces the old one). |
| D3 | The answer's `totals` update the cart read at once | After a `PUT` or `DELETE`, the cart in the query cache takes the answer's `totals` (`toTotals`): the discount line "Giảm giá -X" appears or goes away and the total changes without a second read. `totals.discount` is `merchandiseDiscount` (0 when none). |
| D4 | "The code no longer applies" is detected from the read | A kept code whose read shows no discount is `dropped` (the backend drops the discount at a recalculation without telling). The buyer sees "Mã giảm giá không còn áp dụng cho giỏ hàng này." with "Kiểm tra lại" (sends the `PUT` again: it applies again, or shows the reason) and "Bỏ mã" (`DELETE`). A discount from an automatic promotion alone never shows this state (no kept code). |
| D5 | Every refusal has Vietnamese buyer text | `promotionErrorText` maps the six reasons; a blank or over-long code is checked before any request ("Nhập mã giảm giá.", "Mã giảm giá tối đa 64 ký tự."); a `400` without a reason, an unknown reason, a network failure or any other error gets "Chưa áp dụng được mã giảm giá. Vui lòng thử lại." The refused code is never echoed back from the server; the earlier code stays. |
| D6 | The survey reward shortcut | The reward receipt's "Dùng mã thưởng khi đặt hàng" (visible text matches the accessible name, axe `label-content-name-mismatch`; orchestrator fix after the host e2e at 55cfa2f) calls `queuePromotionCode(code)`, which keeps the code in memory so the cart and checkout field open pre-filled (cleared on apply). It does not navigate and does not apply the code. The reward copy now says the code is single-use and that it expires once an order uses it (backend E05-T12 counts it); the survey's own "not guaranteed" wording is the backend's notice text, unchanged. |
| D7 | A code used up at completion keeps the buyer on checkout | `409` `promotionUsageLimitReached` at `POST …/checkout/complete` is the problem `PROMOTION_USAGE_LIMIT`: the spent code is forgotten, the client asks `POST …/recalculate` (best effort) and re-reads the cart, so the summary shows the total without the discount; the notice says "Mã giảm giá vừa được dùng hết lượt nên chưa áp dụng cho đơn này. Giỏ hàng đã được cập nhật, vui lòng kiểm tra lại tổng tiền." with a link to the cart. Nothing is placed; the buyer chooses again to place the order at the new total (the next attempt's `totalChanged` is reset by the existing stale-attempt rule, ADR-006 D6). |

## 2. Deferred and Rejected

- **Deferred:** persisting the kept code across a reload (needs a decision on where a credential-like value may live; sessionStorage is not used because ADR-020 D4 keeps codes out of storage); showing a per-line discount; a list of the buyer's available codes (the backend has no such read).
- **Rejected:** applying the code automatically when the page opens; a countdown or lock on the code; hiding the field for guests (a guest cart accepts the code; checkout then asks to sign in).

## 3. Consequences and Known Backend Limits

- The reward code is single-use but not bound to a customer: whoever applies it first and places the order uses it. The field never claims otherwise. (Confirmed by user decision 2026-12-03: first to use it wins; not bound in the MVP.)
- The cart read never shows the code. A buyer who reloads sees the discount but not the code; "Bỏ mã" is shown only when this session kept the code (an unnamed discount may come from an automatic promotion).
- The refusal copy and the wording of D4–D7 are confirmed by user decision 2026-12-03 (E); the behavior follows the backend's ASSUMPTIONs (one code, `BEST` strategy, refusal reasons).

## 4. Assumptions (items 1 and 2 confirmed by user decision 2026-12-03 (E); item 3 still needs confirmation)

1. The Vietnamese wording of the six refusals, the "no longer applies" state, the checkout completion notice, and the single-use hint ("Mã dùng một lần sẽ hết hiệu lực sau khi bạn đặt hàng.").
2. The control is shown on both the cart page and the checkout summary (not checkout only).
3. The code is forgotten on a full page reload (D2).

---

## 5. Amendment 2026-12-03 (run 17): the cart read carries the code (E04-T08)

Backend ADR-081 D6 (E07-T30, backend store run 22 at `6524080c`, additive) adds `promotionCode`, `promotionCodeApplied` and `promotionCodeReason` to the cart read (`CartDetailResponse`, also the claim answer; addendum of `MARKET-NOTICE-2026-12-03-cart-promotion-codes.md`). Quoted from the backend DTO: "`promotionCode` is the manual code on the cart (or null); `promotionCodeApplied` says whether it gave a discount in the last recalculation; when it did not, `promotionCodeReason` is the refusal reason in the apply route's vocabulary". ADR-081 D6: "a code that stops applying stays on the cart (shown with its reason) until the buyer removes it" (backend ASSUMPTION). The `PUT`/`DELETE` answers are unchanged.

**Supersedes in part (this ADR's own text, which was a `PROPOSED`-time autopilot choice):**

| Was | Now |
|---|---|
| D2 (code kept per cart ID in memory) | The applied code, "Bỏ mã" and the dropped state come from the read (`toCart().promotion = { code, applied, reason }`), so they survive a full reload and the web sign-in redirect. `usePromotionStore` keeps only the survey reward `prefill`. The `PUT`/`DELETE` answers still write the totals and the code into the cached cart at once (D3 stays). |
| D4 (dropped detected from "kept code, no discount"; "Kiểm tra lại" re-sends the `PUT`) | `dropped` is `promotion.applied === false`; the reason is `promotion.reason` shown with the existing Vietnamese refusal copy (`promotionReasonText`), under "Mã giảm giá không còn áp dụng cho giỏ hàng này." **"Kiểm tra lại" is removed:** the read already gives the reason, and the backend re-checks the code at every cart change, so a second request adds nothing (the buyer can still type a code again or "Bỏ mã"). A stored code without a known reason shows only the dropped line. |
| D7 (spent code forgotten at completion) | The spent code stays on the cart with `promotionUsageLimitReached` (backend D6); the client still asks `POST …/recalculate` and re-reads, and the field shows the reason "Mã này đã được dùng hết lượt." |
| §3 first two bullets, §4 item 3 ("code forgotten on reload") | No longer true. A code from an automatic promotion alone is not shown as a code (the read has `promotionCode: null`). |

§4 items 1 and 2 are confirmed by user decision 2026-12-03 (E). The §5 rule: a code that stops applying stays visible with its reason until the buyer removes it (follows the backend's own rule), confirmed by user decision 2026-12-03 (E).
