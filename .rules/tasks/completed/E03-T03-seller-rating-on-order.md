# E03-T03 Seller rating on the order

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [03-reviews-and-seller-rating.md](../03-reviews-and-seller-rating.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-015](../../adr/015-reviews-and-seller-rating-client.md) D4, D6, D9, D11; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J9
- **Backend Contracts:** built `SellerRatingController` routes (plan §3); open R27 (refusal reasons)
- **Prerequisites:** E03-T01, E03-T02 (approved)
- **Status:** approved (autopilot, 2026-12-02), e2e criterion open

## Objective
"Đánh giá quán" on a completed order's detail in both apps: create (overall required, delivery speed on a delivery, packaging), edit, withdraw, hidden state, refusals. Exclusions: line reviews (E03-T04).

## Acceptance Criteria
- [x] A completed order shows the block; the form requires the overall score; edit sends only changed scores with the stored `version`; withdraw asks first with "Giữ lại" as the safe action (`SellerRating.test.jsx`, page tests in both apps against the mock).
- [x] States: loading, load failure with "Thử lại", hidden rating read-only, refusals (`422` → "Chỉ món đã giao mới đánh giá được.", stale `409`), offline disables sending. An order that is not completed shows no block and reads nothing.
- [ ] Platform coverage: e2e specs in both `orders.spec.js` (web signs in through the stand-in issuer; Mini App at 360 px); **host-only, not run here: open until the orchestrator confirms**. The specs allow the expected `404` of an unrated order in the console check.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (60 files, 605 tests), `yarn build`, `npx playwright test --list` (web 70, Zalo 28).
- [x] No secrets or personal data in code, bundles, logs or storage (scores only).

## Implementation Steps
- [x] Read the order pages, `OrderDetail`, `useConfirm` and the order tests.
- [x] Hypothesis: one flow hook in shared-logic keeps both apps' pages to one line each.
- [x] Implement `useSellerRatingFlow`, `RatingInput`, `SellerRating`, `use-online.js`, `button--link`, the `feedback` slot of `OrderDetail`, page wiring; tests; e2e.
- [x] Run the gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 7)
- **Verified:** vitest 60 files, 605 tests (15 new); lint, deps, build clean; `playwright test --list` web 70, Zalo 28. No browser here.
- **References Consulted:** ADR-015; built `SellerRatingService` (refusals), `OrderDetail`, `ConfirmDialog`.
- **Changes:** `shared-logic/src/feedback/ratings.js` (`useSellerRatingFlow`), `ui` `SellerRating.jsx`, `use-online.js`, styles, `Orders.jsx` slot, both `OrderDetailPage.jsx`, tests and e2e.
- **Blockers/Decisions:** the order has no `deliverySpeed` rule on the backend, so the client offers it only for `DELIVERY` (ADR-015 D4). The built `404` for "no rating" shows in the browser console; the specs whitelist it. Worth asking the backend for a `200` with `null` (add to R25 when it is next written; not blocking).
- **Next:** E03-T04 line reviews (provisional until R25).

### 2026-12-02 (Session 2, autopilot run 8): host e2e fix
- The host gate failed the seller-rating specs: the session lives in memory, so `page.goto` after signing in dropped it. Fixed in the specs only (`f20fef5`): Mini App signs in with the order as `returnTo`; the web spec reaches the open order through the account menu, never by reload. The orchestrator re-runs the host gate; the e2e criterion stays open.
