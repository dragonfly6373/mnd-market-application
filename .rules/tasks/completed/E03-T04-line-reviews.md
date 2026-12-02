# E03-T04 Line reviews

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [03-reviews-and-seller-rating.md](../03-reviews-and-seller-rating.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-015](../../adr/015-reviews-and-seller-rating-client.md) D5, D6, D9, D11; [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D2, D4; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J9
- **Backend Contracts:** built `POST/PATCH/DELETE /reviews`, `GET /me/reviews?orderId=` (backend E16-T26), `items[].id` (backend E08-T20), refusal `reason`s (backend E16-T24); [backend ADR-075](../../backend-api/adr/075-market-storefront-requests-2026-12-02.md) D2, D4, D9
- **Prerequisites:** E03-T01..T03 (approved); backend E08-T20, E16-T24, E16-T26 built (approved 2026-12-02)
- **Status:** approved (autopilot, 2026-12-02), e2e criterion open

## Objective
"Viết đánh giá" on each line of a completed order in both apps: form (stars, optional title, body 10 to 2000 characters with a counter), edit from the stored text, withdraw, hidden state, refusals. No longer provisional: the line ID and the buyer's reviews are built (the original plan's R25 mock was replaced by backend ADR-075 D4; ADR-018 D2). Exclusions: public reviews (E03-T05).

## Acceptance Criteria
- [x] A completed order's line shows the control only once `GET /me/reviews?orderId=` has been read; submit sends `{orderId, orderItemId, rating, title?, body}` with the trimmed text; edit starts from the stored text and sends only changed fields with the `version`; withdraw asks first (`LineReview.test.jsx`, page tests in both apps, `feedback.test.js`).
- [x] States: client-side validation messages (stars, body length), a refusal keeps the typed text (`422 unverified` → "Chỉ món đã giao mới đánh giá được."), hidden review read-only, offline blocks sending, an order that is not completed shows no control and reads no reviews. The refusal `reason`s of the built E16-T24 are in the mock and read first.
- [ ] Platform coverage: e2e specs in both `orders.spec.js`; **host-only, not run here: open until the orchestrator confirms**.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (61 files, 624 tests), `yarn build`, `npx playwright test --list` (web 72, Zalo 29).
- [x] No secrets or unmasked personal data in code, bundles, logs or storage: the review text lives in component state and the query cache only; the test renders `<img onerror>` as text.

## Implementation Steps
- [x] Read the built `MyReviewController`, `BuyerOrderLine`, the backend ADR-075 and the order page code.
- [x] Hypothesis: with `items[].id` and `/me/reviews` built, no provisional mock is needed for the review state.
- [x] Implement `fetchMyReviews`, `useMyReviews`, `useLineReviewFlow`, `LineReview`, the `renderLineAction` slot, the line `id` and `productId` in the order adapter, the `reason`s and `GET /me/reviews` in the feedback mock.
- [x] Run the gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 7)
- **Verified:** vitest 61 files, 624 tests pass (34 new across E03-T04); lint, deps, build clean; `playwright test --list` web 72, Zalo 29; MemAvailable 5.4 GiB. No browser: e2e is host-only.
- **References Consulted:** backend ADR-075, `MyReviewController`/`MyReviewResponse`, `BuyerOrderLine`, ADR-015, ADR-018.
- **Changes:** `shared-logic` feedback (`reviews.js`, mocks, orders adapter and mock), `ui` `LineReview.jsx`, `Orders.jsx`, styles, both `OrderDetailPage.jsx`, tests and e2e. The order adapter now keeps `productId` (not personal data; the old test that forbade it was updated).
- **Blockers/Decisions:** ASSUMPTION (backend's own, ADR-018 D2): `GET /me/reviews` returns a plain array. A review of a withdrawn line can be written again (backend rule, SAD §9 Q1).
- **Next:** E03-T05 public reviews, helpful vote and report (not started in this run: the run's limit of four implementation tasks was reached).

### 2026-12-02 (Session 2, autopilot run 8): host e2e fix
- The Mini App line-review spec failed for the same reason (reload after sign-in); it now signs in with the order as `returnTo` (`f20fef5`). The orchestrator re-runs the host gate; the e2e criterion stays open.
