# E04-T08 Adopt the Cart-Read Promotion Code

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** `sandbox/main`
- **Parent Epic:** [04-post-delivery-surveys.md](04-post-delivery-surveys.md) (archived; follow-up of E04-T07, added 2026-12-03); master index [README](../README.md)
- **Specs & ADRs:** [ADR-021](../../adr/021-checkout-promotion-code.md) D2, D3, D4, D7 and §5 (amendment); Storefront SAD §4 J5
- **Backend Contracts:** built (backend store run 22, `6524080c`; its host gate was running when this was written): backend ADR-081 D6 (E07-T30); addendum of `MARKET-NOTICE-2026-12-03-cart-promotion-codes.md`; `CartDetailResponse` fields `promotionCode`, `promotionCodeApplied`, `promotionCodeReason`
- **Prerequisites:** E04-T07 (approved; host e2e passed at fa15ec1)
- **Status:** approved (autopilot, 2026-12-03)

## Objective
Both apps read the stored promotion code from the cart read: the applied code, "Bỏ mã" and the "không còn áp dụng" state with its reason survive a reload. Drop the per-cart in-memory code store; keep the `PUT`/`DELETE` answers for immediate totals. Exclusions: any new backend request; the survey reward prefill (unchanged).

## Acceptance Criteria
- [x] `toCart` returns `promotion { code, applied, reason }` or null; a backend without the fields gives null (unit tests, carts.test.js).
- [x] `usePromotionCode` takes code, state and reason from the cart read; `usePromotionStore.codeByCart`, `keep`, `forget` and `recheck` are gone; the `PUT`/`DELETE` answers write totals and promotion into the cached cart.
- [x] The dropped state shows the reason from the read with the existing refusal copy; "Kiểm tra lại" is removed (justified in ADR-021 §5).
- [x] The mock stores the code, keeps it when it stops applying, and returns the three fields on the read; a re-check applies it again by itself (mock and unit tests).
- [x] Page tests (both apps): drop with reason, reload keeps the code, applies again after adding back, "Bỏ mã"; checkout: the spent code stays with "Mã này đã được dùng hết lượt.".
- [x] e2e specs of both apps updated (reload keeps the code and the reason; no "Kiểm tra lại"); `npx playwright test --list`: buyer-web 100, buyer-zalo-app 42. Host run pending.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (83 files, 853 tests), `yarn build`.
- [x] No secrets; the code is not logged, stored on the device, or put in a URL (storage assertion in the e2e spec kept).

## Implementation Steps
- [x] Read the notice addendum, the backend `CartDetailResponse`, `CartService` (reason mapping) and ADR-081 D6.
- [x] `toCartPromotion`, hook, `promotionState(cart)`, `promotionReasonText`, `PromotionCode` reason line, mock, `checkout.js`.
- [x] Unit, page and e2e tests; ADR-021 §5, INDEX, QUICK-REFERENCE, SAD J5, epic, README.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 17)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn vitest run --maxWorkers=2`: 83 files, 853 tests passed; `yarn build` OK; `npx playwright test --list` (per app): 100 and 42. E2E is host only: the changed `promotion.spec.js` of both apps is unconfirmed.
- **References Consulted:** the notice addendum; backend `CartDetailResponse` (javadoc quoted in ADR-021 §5), `CartService.promotionCodeReason`/`promotionRefusalReason` (an unknown outcome maps to `promotionNotApplicable`, so a stored non-applied code always has a reason); backend ADR-081 D6.
- **Changes:** `carts.js` (`toCartPromotion`), `promotions.js`, `checkout.js`, `carts.mock.js`, `ui/PromotionCode.jsx`, `_promotion.scss`, Cart and Checkout pages of both apps, tests, e2e specs.
- **Blockers/Decisions:** the backend's host gate for run 22 was still running; the contract is additive, so the client tolerates the fields' absence (no code shown until they arrive). The lesson from fa15ec1 holds: no new control was added (visible text of "Bỏ mã" equals its name).
- **Next:** host e2e of both `promotion.spec.js`.

### 2026-12-03 (Session 2, autopilot run 18)
- **Verified:** PASSED on host e2e at 76925ea (orchestrator, 2026-12-03). The host e2e at cdb5728 had failed 3 tests: `promotion.spec.js:84` in both apps expected "Tổng cộng" 90.000 after the second portion, but GIAM10 applies again, so the total is 81.000. Orchestrator fix `76925ea` (expected 81.000). Host gate: `yarn lint` clean, vitest 853/853, build OK, e2e buyer-web 100/100, buyer-zalo-app 42/42.
- **Blockers/Decisions:** none. The ADR-021 §4 items 1-2, §5 and `REASON_COPY` ASSUMPTION markers stay with the user (not yet confirmed).
- **Next:** none; closed.
