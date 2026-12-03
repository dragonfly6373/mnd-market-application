# E04-T07 Checkout Promotion Code

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** `sandbox/main`
- **Parent Epic:** [04-post-delivery-surveys.md](04-post-delivery-surveys.md) (archived; follow-up of ADR-020 §3, added 2026-12-03); master index [README](../README.md)
- **Specs & ADRs:** [ADR-021](../../adr/021-checkout-promotion-code.md) D1–D7; [ADR-020](../../adr/020-survey-reward-code-client.md) D4, §3; [ADR-006](../../adr/006-checkout-client-flow.md) D6, D8; Storefront SAD §4 J5
- **Backend Contracts:** built (backend `main` f9251adb): backend ADR-081 (E07-T27) `PUT|DELETE /carts/{cartId}/promotion-code`; backend ADR-079 (E05-T12) redemption counting; the notice `MARKET-NOTICE-2026-12-03-cart-promotion-codes.md`
- **Prerequisites:** E04-T06 (approved; host e2e passed at e530531); E02-T06 (checkout)
- **Status:** approved (autopilot, 2026-12-03)

## Objective
A promotion-code field on the cart and checkout summary in both apps (apply, replace, remove), the discount line and new totals from the answer, Vietnamese messages for every refusal, the "no longer applies" state with "Kiểm tra lại", the completion `409 promotionUsageLimitReached` path, and the reward-receipt shortcut. Shared logic in `shared-logic/promotions`, control in `ui/PromotionCode`. Excludes: persisting the code, a list of codes, any backend change.

## Acceptance Criteria
- [x] `toTotals` carries `discount`; `applyPromotionCode`, `removePromotionCode`, `recalculateCart` send the code only, with the guest token (unit tests, 10).
- [x] Each of the six refusal reasons, a blank and an over-long code, an unknown reason and a `400` without reason show Vietnamese text (unit and page tests).
- [x] The discount line and total change from the answer; replace keeps the earlier code on a refusal; remove brings the totals back (page tests, both apps).
- [x] A kept code whose read has no discount shows "không còn áp dụng", "Kiểm tra lại" gives the reason or applies again (page tests, both apps).
- [x] Completion `409 promotionUsageLimitReached`: the buyer stays on checkout, the code is forgotten, `POST …/recalculate` is sent, the summary shows no discount, the next order is placed (unit, page tests; e2e specs).
- [x] The reward receipt shortcut queues the code in memory only; the reward copy says single-use (survey page tests, both apps).
- [x] Mock of backend ADR-081 and ADR-079 (`MOCK_PROMOTION_CODES`, recalculate route, completion refusal) and e2e specs for both apps written (`npx playwright test --list`: buyer-web 100 (two projects), buyer-zalo-app 42).
- [x] Host e2e of the two new specs: PASSED on host e2e at fa15ec1 (orchestrator 2026-12-03).
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (83 files, 852 tests), `yarn build`.
- [x] No secrets; the code is not logged, stored, or put in a URL (page tests assert storage).

## Implementation Steps
- [x] Read the notice, the backend controller and DTOs, ADR-081, ADR-079.
- [x] Shared logic, mock, ui control, pages of both apps, checkout problem, shortcut.
- [x] Unit, page and e2e tests; ADR-021, INDEX, QUICK-REFERENCE, SAD J5, README.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 16)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn vitest run --maxWorkers=2`: 83 files, 852 tests passed (new: shared-logic promotions 10, Promotion page tests 4 per app, survey shortcut assertion in both SurveyAnswer tests); `yarn build` OK; `npx playwright test --list`: buyer-web 100 (two projects), buyer-zalo-app 42. E2E is host only: the two new specs are written and unconfirmed. MemAvailable ≈ 8 GiB.
- **References Consulted:** `/contracts/backend-requests/processed/MARKET-NOTICE-2026-12-03-cart-promotion-codes.md`; backend `CartController` lines 138–154 ("the buyer's promotion code (one per cart). Refusals carry a reason"), `CartPromotionCodeResponse(code, applied, totals)`, `CartTotalsResponse`, `CartService.applyPromotionCode` (trim, blank or over-long → 400 without reason), ADR-081 D1–D5, ADR-079 D1–D9 (D6: completion refusal `409 promotionUsageLimitReached`).
- **Changes:** `shared-logic/promotions/*`, `carts.js` (`toTotals`, `totals.discount`), `checkout.js` (`PROMOTION_USAGE_LIMIT`, recalculate after it), `mocks/carts.mock.js` (codes, routes, recalc, completion), `ui/PromotionCode.jsx`, `_promotion.scss`, `Cart.jsx` (discount row), `RewardCode.jsx` (shortcut, single-use copy), Cart and Checkout pages of both apps, tests, e2e `promotion.spec.js` in both apps.
- **Blockers/Decisions:** the code is forgotten on a full reload (ADR-021 D2, ASSUMPTION). No backend request needed. The mock drops a code's link when it stops applying (backend ADR-081 D5), so it does not return by itself.
- **Next:** host gate (e2e of the two new specs).

### 2026-12-03 (host gate, orchestrator; recorded in run 17)
- **Verified:** PASSED on host e2e at fa15ec1 (orchestrator 2026-12-03), including `promotion.spec.js` of both apps. Host gate: `yarn lint` clean, vitest 852/852, build OK, e2e buyer-web 100/100, buyer-zalo-app 42/42. The first host run at 55cfa2f failed 3 tests (buyer-web `surveys.spec.js` rewarded survey in two projects, buyer-zalo-app one): axe `label-content-name-mismatch` on the reward button (visible "Dùng mã khi đặt hàng" was not part of its aria-label). Orchestrator fix fa15ec1: visible text "Dùng mã thưởng khi đặt hàng" (ADR-021 D6 updated).
- **Lesson for new controls:** the visible text of a control must be a part of its accessible name (axe `label-content-name-mismatch`).
- **Decision:** user decision 2026-12-03 B: survey reward codes stay single-use and are NOT bound to a customer in the MVP (first to use it wins). The copy says single-use and never calls the code personal.
