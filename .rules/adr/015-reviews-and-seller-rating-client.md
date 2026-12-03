# ADR-015: Reviews and Seller Rating in the Storefront

**Status:** APPROVED (autopilot, 2026-12-02). D1 is the user's decision; D2–D11 are autopilot design choices, and the product choices among them are marked confirmed by user decision 2026-12-03.
**Date:** 2026-12-02
**Scope:** The buyer's side of the backend's built feedback module for reviews and seller ratings: rating the seller of a completed order, reviewing a purchased line, reading a product's public reviews, marking one helpful, reporting one, and showing a stall's rating. It extends [ADR-001](001-storefront-architecture.md) D1 (non-goals do not list reviews) and does not change any earlier decision.
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J9, §9; [plan](../plans/buyer-feedback-booking-plan.md) §3
**Related ADRs:** ADR-001 D5, D12; ADR-003 D2; ADR-012
**Backend records relied on:** [Feedback SAD](../backend-api/specs/02-11_SAD_Feedback_Management.md) §4–§6, §11.6; backend ADR-034 D9, ADR-035; the built `ReviewController`, `SellerRatingController`, `ProductReviewController`, `ReviewReportController`, `HelpfulVoteController` (backend E16-T03, T04, T07, T09). Where the SAD and the code differ, the code wins.
**Backend requests:** R25 order lines need an ID and the review state (`MARKET-REQ-2026-12-02-order-detail-review-hooks.md`, moved to `/contracts/backend-requests/processed/`), R26 rating on listings (`MARKET-REQ-2026-12-02-stall-rating-on-listings.md`, moved to `/contracts/backend-requests/processed/`), R27 refusal reasons (`MARKET-REQ-2026-12-02-feedback-review-refusal-reasons.md`, moved to `/contracts/backend-requests/processed/`)
**Tasks:** [Epic 03](../tasks/completed/03-reviews-and-seller-rating.md)

---

## 1. Problem

The backend built reviews (per purchased order line) and seller ratings (per order, summarized per store). The storefront has no screen for them. The built contract has three gaps: the order detail lines have no `orderItemId` and no review state (R25); the listing item has no `storeId` or rating (R26); refusals differ only by English message (R27).

## 2. Decisions

| # | Decision | Detail |
|---|---|---|
| D1 | Build scope A | **User decision 2026-12-02:** a buyer reviews a completed order (create, edit, report a review as the backend allows), and the stall page and the listing show the stall's rating. |
| D2 | Who can do what | Reading a rating summary and a product's reviews works with the storefront key alone (the built routes admit a publishable key). Writing (rate, review, edit, withdraw, helpful vote, report) needs a signed-in buyer, on both platforms. A signed-out buyer who taps a write action goes to `/sign-in?returnTo=<path>` (ADR-004). |
| D3 | Stall rating | The stall page reads `GET /stores/{storeId}/rating-summary` with the `storeId` of the stall profile. It shows the average with one decimal in Vietnamese format (`4,6`), five stars, and the count ("37 đánh giá"). Zero ratings: "Chưa có đánh giá" and no stars. A failed read hides the block quietly and never blocks the stall page. **Confirmed by user decision 2026-12-03:** average and count only, no per-star bars (the summary has `ratingCounts`, so bars can follow). |
| D4 | Seller rating of an order | On the order detail (`/orders/:orderId`), for an order whose `buyerStatus` is `completed`, a block "Đánh giá quán" shows: no rating yet (`GET /orders/{orderId}/seller-rating` is `404`) → a form; a rating → its stars with "Sửa" and "Xóa đánh giá". Fields: `overall` 1–5 (required), `deliverySpeed` 1–5 (optional, offered only when the order's fulfillment mode is `DELIVERY`), `packaging` 1–5 (optional). Edit sends `PATCH /seller-ratings/{id}` with the stored `version` and only changed scores; a stale version (`409`) reloads the rating and asks again. Withdraw is `DELETE` behind `ConfirmDialog`. A `hidden` rating is shown read-only with "Đánh giá của bạn đang được xem xét" and no edit. |
| D5 | Review of a purchased line | In the same screen each line of a completed order has "Viết đánh giá" opening a form: rating 1–5, title (optional, at most 150), body (10 to 2000 characters after trimming; counter shown). The write is `POST /reviews {orderId, orderItemId, rating, title, body}`; edit is `PATCH /reviews/{id}` `{version, …changed fields}` and withdraw `DELETE /reviews/{id}` behind `ConfirmDialog`. The client never sends a store, product, customer or price. **Blocked on R25** for `orderItemId` and the existing review of a line; until answered the screen runs on a provisional mock of the requested keys (`items[].id`, `items[].review`). **Confirmed by user decision 2026-12-03:** no photo upload (the backend defers media). |
| D6 | Verified purchase | The backend decides (`422` for an undelivered line). The client shows the forms only for a `completed` order and maps `422` to "Chỉ món đã giao mới đánh giá được". |
| D7 | Public reviews | A product card on the stall page gets "Xem đánh giá (n)" only when its review count is known from `GET /products/{productId}/rating-summary` (read lazily, never prefetched with the stall page). The panel lists `GET /products/{productId}/reviews?page&limit=10&sort=` (sort `newest` default, `highest`, `lowest`, `most_helpful`) with "Xem thêm", the stars, title, body, "Đã mua hàng" when `verifiedPurchase`, "Đã chỉnh sửa" when `edited`, the store's reply (`storeReply`) and "Hữu ích (n)". No reviewer name or ID exists in the contract and none is shown. **Confirmed by user decision 2026-12-03:** the review panel is opened by tap, never shown inline, to keep the stall page within the ADR-001 D14 budget. |
| D8 | Helpful and report | "Hữu ích" is `PUT`/`DELETE /reviews/{id}/helpful-vote` (idempotent; the response carries `helpfulCount` and `voted`). Own review: the backend refuses (`403`), so the client hides the button on a review the buyer wrote when R25 or the write response tells it; otherwise it shows the refusal text. "Báo cáo" opens a dialog with reasons `spam`, `offensive`, `off_topic`, `personal_data`, `other` (Vietnamese labels) and an optional note (at most 500). A second report is `409` → "Bạn đã báo cáo đánh giá này". The note is never logged. |
| D9 | Refusals | Each write maps the status to a Vietnamese message and a next step now, and reads the additive `reason` of R27 when present (never the English message): `409` on edit → reload the review and ask again; `409` on submit → the line is already reviewed, reload the order; `403` → sign in again; `404` → reload; `400` → inline field message from the client's own validation first. A network failure keeps the typed text and offers retry. |
| D10 | Listing rating | A listing card shows a small `★ 4,6 (37)` when the listing item carries `stall.rating {averageRating, ratingCount}` (R26), and nothing otherwise. The adapter and mock accept the field as optional, so the card lights up when the backend adds it. **Confirmed by user decision 2026-12-03:** a stall with fewer than 1 rating shows nothing on the card (not "0"). |
| D11 | State and cache | Server state only (TanStack Query, ADR-001 D5): keys `feedback`/`store-rating`, `seller-rating`, `product-reviews`, `product-rating`. A write invalidates the order detail, its seller rating or the review list, and the store summary of the order's stall. Drafts live in component state only; no review text is persisted, cached beyond the query cache, or logged. |

## 3. Deferred and Rejected

- **Deferred:** photos on reviews (backend defers media); a "my reviews" page (needs a backend list route; R25's alternative); an idea box (`/me/feedback/ideas`, not requested); seller-rating histogram bars; push notification for a store reply.
- **Rejected:** computing or sending any rating aggregate from the client; matching on English refusal messages; storing a reviewer name (the contract has none).

## 4. Tasks Authorized

[Epic 03](../tasks/completed/03-reviews-and-seller-rating.md): E03-T01..T07.
