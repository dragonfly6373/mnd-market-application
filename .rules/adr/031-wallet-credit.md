# ADR-031: Wallet Credit on the Cart and Checkout

**Status:** APPROVED (autopilot, 2026-12-03, run 27). The decision to build it is the user's: "user decision 2026-12-03 (Q10)" (a cart fully covered by wallet credit checks out without a payment provider, and store-api adds a signed-in balance read route). The design below is autopilot's; defaults marked ASSUMPTION need the user's confirmation.
**Date:** 2026-12-03
**Supersedes in part:** [ADR-029](029-order-returns.md) D9 (wallet credit blocked; now unblocked).
**Backend records relied on:** the built cart routes `PUT`/`DELETE /carts/{cartId}/wallet-credit` (backend note `2026-12-04-cart-wallet-credit.md`, store-api run 33, E07-T04); `creditTotal` in the cart and order totals. **Not yet built at this run (store-api run 37, in parallel):** the balance read route and the provider-free placement. They were first built behind a provisional mock; run 28 aligned them with the built shape (§3, §6).

## 1. Decisions

| # | Decision |
|---|---|
| D1 | **Who sees it.** The wallet control shows only for a signed-in buyer. A guest cart gets no control and no request (the backend would answer `409 walletNeedsAccount`); the reason is still worded in case it arrives. |
| D2 | **Apply and remove.** One control on the checkout summary ("Dùng số dư ví"): an amount field (whole VND), "Áp dụng", and "Bỏ số dư" when credit is applied. `PUT …/wallet-credit {amount}` replaces the earlier amount; `DELETE` releases it. The answer's `CartTotalsResponse` is written into the cart in the query cache, so the lines and total change at once. The client sends only the amount, never a price (ADR-001 D5). |
| D3 | **Totals.** `toTotals` reads `creditTotal` (0 when absent). The summary shows "Số dư ví -X" and "Cần thanh toán Y" (`total`, which the backend already nets of credit). |
| D4 | **Suggested amount.** ASSUMPTION (needs user confirmation): the field opens with the largest amount allowed, `min(available balance, payable total before credit)`, and the buyer may lower it. Credit is never applied without the buyer pressing "Áp dụng". |
| D5 | **Refusals.** `409` reasons worded in Vietnamese: `walletNeedsAccount`, `walletCurrencyUnsupported`, `walletCreditUnavailable`, `walletCreditExceedsTotal` (nothing changes on a refusal). A `400` (amount not positive or not whole) is caught client-side first. |
| D6 | **Hold lifetime.** The hold lasts 15 minutes; `prepare` renews it, `complete` spends it, `reset` releases it. A `409 walletCreditUnavailable` at `prepare` or at `complete` (the hold expired or the balance went) shows "Số dư ví không còn đủ hoặc đã hết hạn giữ. Hãy áp dụng lại số dư rồi đặt hàng." and re-reads the cart; the buyer re-applies. The client never auto-retries a spend. |
| D7 | **Balance read.** `useWalletBalance` reads the signed-in balance (`GET /me/wallet`, backend ADR-089 D5): available (balance minus live holds), with its regular and bonus parts. It shows beside the control ("Số dư khả dụng: X") and caps the suggested amount. A failed read hides the balance and keeps the control usable (the backend decides). The balance is held in the query cache only (never logged or persisted). |
| D8 | **Full-credit checkout.** When `creditTotal > 0` and `total === 0`, the form hides the payment-method step and the button reads "Đặt hàng bằng số dư ví". The placement is one call, `POST …/checkout/complete-with-credit`, with no prepare and no provider (backend ADR-089 D3, §6). A cart that is not fully covered keeps the method step; its methods stay the backend's list. |
| D9 | **Account page.** No balance entry on an account page in this run (deferred, ASSUMPTION): the buyer sees the balance where they use it. |
| D10 | **Scope.** Both apps, through `shared-logic` (`wallet/wallet.js`, mock) and `ui` (`WalletCredit`); no new dependency; styling through the tokens. |

## 2. Deferred and rejected scope
Deferred: an account-page wallet entry (D9); wallet top-up, history and withdrawal (backend scope, not requested); a client-side countdown of the hold (the backend does not return its expiry on the read). Rejected: capping credit below the total (the user rejected option c), requiring a small non-credit payment (option b), applying credit automatically.

## 3. Superseded provisional contract (kept as first written; replaced by §6)
1. Balance: `GET /me/wallet` (signed-in) → `{ currencyCode: 'VND', available, regular, bonus }` in whole VND in the usual envelope.
2. Provider-free placement: `POST /carts/{cartId}/checkout` with a body without `providerId` is accepted when the net total is 0 and credit is applied; it answers a snapshot without a payment session. `POST …/checkout/complete` with a body without `sessionId` spends the hold and answers `{ orderId, replayed }` as today.
3. Until run 37's note exists, the mock and `wallet/wallet.js` carry these shapes; the next run aligns them.

## 4. Authorized tasks
[Epic 11](../tasks/completed/11-wallet-credit.md): E11-T01 (credit on cart and checkout, a and d), E11-T02 (balance, b), E11-T03 (full-credit checkout, c), E11-T04 (stubbed e2e). Plan: [wallet-credit-plan.md](../plans/wallet-credit-plan.md). No new MARKET-REQ: the backend already holds this work (user decision Q10).

## 5. Dated note (2026-12-03, run 27, E11-T02): the balance route is built
Store-api `WalletController` (`GET /me/wallet`, E07-T31, backend ADR-089 D2) is built and read live: `{ customerId, currencyCode, balance, regularBalance, bonusBalance, heldAmount, availableAmount }`, whole VND, signed-in buyers only (a key without a person is `403`), a customer without a wallet reads zeros. §3 item 1 and D7 now read this shape (`availableAmount` is the "available"); the body of §3 item 1 is kept as written. §3 item 2 (provider-free placement) is still PROVISIONAL: backend ADR-089 D3..D6 were not filled when this was written.

Run 27, E11-T03: the PROVISIONAL provider-free placement is built as in §3 item 2: `POST …/checkout` with `{}` (no `providerId`) when `creditTotal > 0` and `total === 0`, `POST …/checkout/complete` with `{}`, an order read with no `payment.providerId` and a captured payment state shows "Đã thanh toán bằng số dư ví" (`PaymentView.WALLET`). All of this is "PROVISIONAL (align with store run 37)": the next run replaces it with backend ADR-089 D3..D6 once the store note exists.

## 6. Dated note (2026-12-03, run 28): aligned with backend ADR-089 (store run 37)
- Full-credit placement: `POST /carts/{cartId}/checkout/complete-with-credit`, no body, same auth and cart-token rules as `complete`, answers `{orderId, replayed}`. `placeOrder` calls only this route when there is credit and no provider: no prepare, no `/checkout`, no session; the existing `prepare` still refuses a zero total (`noPayableBalance`). `useCheckout` allows one run at a time, so a click or double submit places one call.
- New reasons: `walletCreditRequired` and `walletCreditPartial` → `CheckoutProblem.WALLET_CHANGED`, copy "Số dư ví đã áp dụng không còn khớp với giỏ hàng. Hãy làm mới trang rồi chọn lại cách thanh toán." with a link to the cart; `walletCustomerAmbiguous` on `GET /me/wallet` hides the balance without a retry (the control stays usable).
- Order read (backend ADR-089 D4): a normal `pending` order, no `payment` object, `totals.creditTotal` covering the total → `isPaidWithCredit` → `PaymentView.WALLET` "Đã thanh toán bằng số dư ví". ASSUMPTION (backend's own): the buyer read carries no payment state; the client keys on `creditTotal`.
- The double `/checkout` POST seen in the host gate was not a double submit: the e2e helper `reachCheckoutSignedIn` first places a guest order that the backend refuses (`403 signInRequired`), and that earlier POST was counted. The specs now clear the call log before the click and assert `['complete-with-credit']`. A partly covered cart is covered by a unit assertion: exactly one `/checkout` and one `/checkout/complete`.
- Host gate for this alignment: pending. Full suite: not run (scoped per testing plan).
