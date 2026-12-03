# E03-T05 Public reviews, helpful vote and report

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [03-reviews-and-seller-rating.md](03-reviews-and-seller-rating.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-015](../../adr/015-reviews-and-seller-rating-client.md) D7, D8, D9, D11; [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D4; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J9
- **Backend Contracts:** built `GET /products/{productId}/reviews`, `GET /products/{productId}/rating-summary`, `PUT|DELETE /reviews/{id}/helpful-vote`, `POST /reviews/{id}/reports` (backend E16-T03, T09); refusal `reason`s (E16-T24); [backend ADR-075](../../backend-api/adr/075-market-storefront-requests-2026-12-02.md) D2
- **Prerequisites:** E03-T01 (adapters and mock, approved)
- **Status:** approved (autopilot, 2026-12-02), e2e criterion open

## Objective
"Xem đánh giá" under each product card of the stall page in both apps: a panel with the summary, sort, paged list ("Xem thêm"), the store's reply, "Hữu ích (n)" and a report dialog. Exclusions: the listing rating (E03-T06, blocked).

## Acceptance Criteria
- [x] Nothing about reviews is read until a panel is opened; the list shows rating, title, body, "Đã mua hàng", date, "Đã chỉnh sửa", store reply, helpful count; sort changes re-read the list; "Xem thêm" pages (`ProductReviews.test.jsx`, `StallPage.test.jsx` in both apps).
- [x] Helpful toggles with the count from the response; an own-review refusal shows the text on that review; the report dialog needs a reason, sends an optional note, and "already reported" closes it and marks the review; a signed-out buyer sees counts as text and a sign-in link back to the stall; no reviewer identity is shown (contract has none).
- [x] States: loading, empty ("Chưa có đánh giá"), failure with retry, offline disables the actions.
- [x] Platform coverage: `reviews.spec.js` in both apps' `e2e/` (open, sort, sign in from the panel without a reload, vote, report; overflow and axe at 360 px); **host e2e passed at d82311a, orchestrator 2026-12-02**.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (62 files, 639 tests), `yarn build`, `npx playwright test --list` (web 74, Zalo 30).
- [x] No secrets or personal data stored or logged: review text and report notes live in component state and the query cache only.

## Implementation Steps
- [x] Read the E03-T01 adapters, the feedback mock, the stall page of both apps.
- [x] Implement `useProductRating`, `useProductReviewsPanel`, `ProductReviews`/`ReviewsPanel`, styles, the stall wiring, tests and e2e.
- [x] Run the gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 8)
- **Verified:** vitest 62 files, 639 tests pass; lint, deps, build clean; `playwright test --list` web 74, Zalo 30; MemAvailable 5.9 GiB. No browser: **the orchestrator re-runs the host e2e gate** (including the run-7 specs fixed in `f20fef5`).
- **References Consulted:** ADR-015 D7, D8, the E03-T01 adapters, the feedback mock.
- **Changes:** `shared-logic` (`useProductRating`, `useProductReviewsPanel`; mock seed moved to `p_mock_07`, the lunch stall's real listing ID), `ui` `ProductReviews.jsx` and styles, both `StallPage.jsx`, tests, `e2e/reviews.spec.js` in both apps. `ui` may not import hooks (check:deps), so the app passes `usePanel`.
- **Blockers/Decisions:** confirmed by user decision 2026-12-03: ADR-015 D7 said the button shows "(n)" once the count is known; to read nothing per card, the button is always "Xem đánh giá" and the count appears inside the opened panel (`ProductReviews.jsx`, summary line). confirmed by user decision 2026-12-03: the helpful state of the buyer is known only for this session (the list carries no `voted`), so a first tap on an already-voted review is an idempotent `PUT`. A signed-out buyer cannot vote or report (the routes need a person); the panel shows a sign-in link instead.
- **Next:** E03-T07 epic gate.
