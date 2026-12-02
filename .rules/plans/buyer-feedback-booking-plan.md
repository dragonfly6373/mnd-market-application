# Plan: Reviews and Seller Rating, Post-Delivery Surveys, Booking

## 1. Scope & References
- **Owner:** not assigned, and autopilot (`sandbox-autopilot`)
- **Parent Roadmap/Epic:** [tasks/README.md](../tasks/README.md); [Epic 03](../tasks/completed/03-reviews-and-seller-rating.md), [Epic 04](../tasks/completed/04-post-delivery-surveys.md), [Epic 05](../tasks/completed/05-booking.md)
- **Objective:** the storefront takes on three scopes of the built backend, in this order (user decision 2026-12-02): A reviews and seller rating, B post-delivery surveys, C booking (slots). The storefront is now the highest-priority module of the project.
- **Boundaries:** `apps/buyer-web`, `apps/buyer-zalo-app`, `packages/ui`, `packages/shared-logic`, `packages/api-client` (no change expected). No new dependency. Merchant and platform screens stay with `mnd-admin-webapp`.
- **Specs:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J9–J11, §9
- **ADRs:** [ADR-015](../adr/015-reviews-and-seller-rating-client.md), [ADR-016](../adr/016-post-delivery-surveys-client.md), [ADR-017](../adr/017-booking-client.md) (approved, autopilot, 2026-12-02)
- **Backend Dependencies:** built: Feedback (E16-T03, T04, T07, T08, T09, T13, T14), Booking (E17-T03, T04, T10), Cart booking lines (E07-T15, E07-T17). Open requests R25–R33 (below). Source of truth: the built controllers and DTOs under `mnd-store-api/src/main/java/com/mnd/store/modules/{feedback,booking,cart}`; where a SAD differs, the code wins (§6).

## 2. Dependency Graph & Critical Path
- Common: a signed-in buyer (Epic 02 E02-T05, E02-T09) and the storefront key (ADR-003 D2). No Epic 03–05 task depends on E02-T08 (the host-only gate); it still gates the phase 1 close.
- A (Epic 03): T01 adapters → T02 stall rating → T03 seller rating on the order → T04 line reviews (provisional until **R25**) → T05 public reviews, helpful, report → T06 listing rating (provisional until **R26**) → T07 gate.
- B (Epic 04): T01 adapters and mocks → T02 pending list and dismissal → T03 answering form → T04 history, results, receipt → T05 gate. Needs a delivered order (backend creates invitations when `pending` is read).
- C (Epic 05): T01 adapters and mocks → T02 slot picker (provisional until **R30**, Blocking) → T03 booking line in the cart (**R31**) → T04 checkout rules and refusals (**R32**) → T05 my bookings (**R33**) → T06 gate.
- Order of work: Epic 03, then 04, then 05. Within an epic, strictly by task number. A and B share only the feedback mock helpers (E03-T01).
- Parallel work allowed: none in one session (one task active at a time).

## 3. Scope A: Reviews and Seller Rating (ADR-015)

**Screens and routes.** No new route. Stall page `/stalls/:stallId` gets a rating block and per-product "Xem đánh giá" panels; order detail `/orders/:orderId` gets "Đánh giá quán" and per-line "Viết đánh giá"; listing cards get `★ 4,6 (37)`. Same shared components in both apps (`packages/ui`: `Rating`, `RatingInput`, `SellerRating`, `ReviewForm`, `ReviewList`); each app wires its page. The Mini App has no difference.

**State ownership.** Server state only (query keys under `feedback`); forms in component state; no persistence.

| Contract (built) | Route | Request | Response keys | Refusals |
|---|---|---|---|---|
| Store rating summary | `GET /stores/{storeId}/rating-summary` (key or person) | none | `storeId, ratingCount, averageRating, ratingCounts{"1".."5"}` | `400` invalid id |
| Seller rating read | `GET /orders/{orderId}/seller-rating` (person) | none | `id, storeId, orderId, overall, deliverySpeed, packaging, status, version, createdAt, updatedAt` | `404` none, `403` not owner |
| Seller rating write | `POST /orders/{orderId}/seller-rating` | `{overall, deliverySpeed?, packaging?}` | as above (`201`) | `422` unverified, `409` duplicate, `400` |
| Seller rating edit | `PATCH /seller-ratings/{id}` | `{version, overall?, deliverySpeed?, packaging?}` | as above | `409` hidden or stale, `400` no change |
| Seller rating withdraw | `DELETE /seller-ratings/{id}` | none | `204` | `404`, `403` |
| Product rating summary | `GET /products/{productId}/rating-summary` | none | `productId, reviewCount, averageRating, ratingCounts` | |
| Product reviews | `GET /products/{productId}/reviews?page&limit&sort` | sort `newest\|oldest\|highest\|lowest\|most_helpful` | paginated `id, productId, variantId, rating, title, body, verifiedPurchase, publishedAt, edited, helpfulCount, storeReply{body, repliedAt, edited}` | `400` |
| Review write | `POST /reviews` | `{orderId, orderItemId, rating, title?, body}` | `id, storeId, productId, variantId, orderId, orderItemId, rating, title, body, status, verifiedPurchase, version, publishedAt, createdAt, updatedAt` (`201`) | `404, 403, 422, 409, 400` |
| Review edit / withdraw | `PATCH /reviews/{id}` `{version, rating?, title?, body?}`; `DELETE /reviews/{id}` | | as above; `204` | `409` hidden or stale, `400` |
| Helpful vote | `PUT` / `DELETE /reviews/{id}/helpful-vote` | none | `reviewId, helpfulCount, voted` | `403` own review |
| Report | `POST /reviews/{id}/reports` | `{reasonCode, note?}` | `id, reviewId, reasonCode, status, createdAt` (`201`) | `409` already reported, `400` |

**Empty, error, offline.** No rating: "Chưa có đánh giá". Summary failure: block hidden. Write failure: typed text kept, retry offered. Offline: the form disables "Gửi" with "Bạn đang ngoại tuyến". **Accessibility:** star inputs are a radio group with labels "1 sao" … "5 sao"; the average has a text equivalent ("4,6 trên 5, 37 đánh giá"); the report dialog traps focus (ConfirmDialog pattern).

**Gaps and requests.** R25 `items[].id`, `items[].review`, `reviewable` on the order detail (**blocks** real line reviews); R26 `stall.rating` on listing items; R27 refusal `reason`s.

## 4. Scope B: Post-Delivery Surveys (ADR-016)

**Screens and routes.** `/surveys` (pending list, answered history), `/surveys/:surveyId?invitation=<id>` (answer), `/surveys/:surveyId/results` (shared results). Account menu entry "Khảo sát" on web; a link from the Mini App's orders page. The order detail shows a "Khảo sát về đơn này" card for a pending item of that order. Same components in both apps.

**State ownership.** Server state for lists and the survey definition; answers, page index and profile values in component state; the receipt code in component state for the result screen only.

| Contract (built) | Route | Request | Response keys |
|---|---|---|---|
| Pending | `GET /me/feedback/surveys/pending` | none | `{data: [{invitationId, surveyId, storeId, name, triggerType, orderId, surveyVersion, respondentMode, eligibleFrom, expiresAt, closesAt}], complete}` |
| Dismiss | `POST /me/feedback/survey-invitations/{id}/dismissal` | none | `invitationId, surveyId, status, closedOn` |
| Read | `GET /feedback/surveys/{id}` + `Accept-Language` | none | `id, storeId, name, trigger, open, closedReason, opensAt, closesAt, surveyVersion, respondentMode, locale, questions[{key, type, label, required, options[{code, label}], maxLength, page, showIf}], profileFields[{field, requirement}], notice{locale, items[{code, requirement, text}], noticeHash}, noticeHash, referenceLists{version, cities, religions}, profilePlacement` |
| Submit | `POST /feedback/surveys/{id}/responses` + `Idempotency-Key` | `{surveyVersion, noticeHash, invitationId, answers[{questionKey, value\|choices\|text}], profile{name, contactType, contactValue, gender, birthdate, timeZone, religionCode, religionConsent, cityCode, locationSource}, contactRequested}` | `StoredSurveyResponse`: `surveyId, surveyVersion, respondentMode, receiptCode, submittedOn, submittedAt, withdrawn, answers, profile` (`201`) |
| Answered | `GET /me/feedback/surveys/answered?page&limit` | | `{data: [{surveyId, storeId, name, answeredOn, resultsAvailable, reply, repliedAt}], total, page, limit}` |
| Results | `GET /me/feedback/surveys/{surveyId}/results` | | `SharedSurveyResults`: `surveyId, storeId, name, surveyVersion, respondentMode, source, computedAt, suppressed, responseCount, unauthenticatedCount, questions[{key, type, suppressed, answered, nps, csat, mean, distribution[{value, count, suppressed}], textAnswers}], profile[{field, buckets}], featuredAnswers[{questionKey, text}]` |
| Own answers by receipt | `GET/DELETE /feedback/survey-responses/mine` + `X-Survey-Receipt` | | `StoredSurveyResponse` |

Question types and their answers: `nps` value 0–10, `csat` 1–5, `ces` 1–7, `rating` 1–5, `single_choice` one `choices` entry, `multi_choice` several, `text` up to `maxLength`. `showIf` grammar per ADR-016 D5. **Empty, error, offline:** no pending → "Bạn chưa có khảo sát nào"; `complete: false` notice; submission failure keeps answers and offers retry; leaving the form asks to confirm. **Accessibility:** one question per fieldset with legend; required marked in text, not by colour; progress "Trang 2 / 3"; a validation summary focused on submit; NPS and rating scales are radio groups.

**Gaps and requests.** R28 own response by account (not blocking); R29 refusal `reason`s. Server drafts are unused (ADR-016 D9).

## 5. Scope C: Booking (ADR-017)

**Screens and routes.** The slot picker is a dialog on the stall page for a bookable variant; the booking line shows in `/cart` and `/checkout`; `/bookings` lists the buyer's bookings (account menu on web; beside orders in the Mini App). Same components in both apps.

**State ownership.** Availability: server state (`staleTime` 15 s). The cart owns the hold (backend); the client keeps nothing beyond ADR-005. Picker selection: component state.

| Contract (built) | Route | Request | Response keys | Refusals |
|---|---|---|---|---|
| Availability | `GET /booking/resources/{resourceId}/availability` (key or person) | query `channelId` (required), `regionId`, `from`, `to` (ISO-8601 offset; window at most 31 days, default 7) | `[{slotId, startsAt, endsAt, remaining, minParticipants, price{amount, currencyCode, source, discountBp, nextChangeAt}}]` | `400 channelRequired`, `invalidWindow`, `unknownRegion`; `422 regionNotServed`; `404` |
| Hold (via cart) | `POST /carts/{cartId}/line-items` (ADR-005) | `{variantId, quantity, slotId}` | cart line | `400` slotRequired, slotOnOrdinaryVariant, bookingStoreMismatch; `409` slot full or closed; guest cart → `bookingLineNotMergeable` at claim |
| Checkout | the checkout calls of ADR-006 | | | `422 bookingPrepaidOnly` (reason); `409` lapsed hold on a full slot |
| My bookings | `GET /booking/me/bookings?status&page&limit` (person) | | paginated `{instanceId, orderId, slotId, resourceId, startsAt, endsAt, quantity, status}` | `400` invalidStatus, invalidPaging |

**Empty, error, offline.** No slot in the window: "Không còn giờ trống trong khoảng này" with "Xem ngày khác". Region refusal: ADR-017 D3. Offline: the picker keeps the last list marked "Có thể đã cũ" and disables confirm. **Accessibility:** ADR-017 D12.

**Gaps and requests.** R30 bookable variant discovery (**Blocking**: without it no booking can start; Epic 05 builds on a mock of the requested shape and cannot close its gate); R31 cart line booking facts and hold lifetime; R32 refusal reasons; R33 my bookings display fields.

## 6. Where the built code and the documents differ (recorded 2026-12-02)

- Feedback SAD §11.6 lists the survey and review routes; the built controllers add `/me/feedback/survey-invitations/{id}/draft` (E16-T14), `/feedback/survey-channels/{slug}` and the shared-results routes. We use the first set only (ADR-016).
- Reviews: no list of the caller's reviews exists (Feedback SAD does not promise one); the order detail does not carry the line ID. Both are R25.
- Booking: `channelId` is required on availability (the code answers `400 channelRequired`); the SAD example omits it. The cluster's `salesChannelId` serves (ADR-017 D3).
- `regionNotServed` and `unknownRegion` are, in the backend's decision, an error code or a reason: unconfirmed, so R32 asks.

## 7. Open Questions (every one marked ASSUMPTION in the ADRs)

1. Average and count only on the stall page, or also per-star bars (ADR-015 D3)?
2. No photo upload on reviews, no review panel inline (ADR-015 D5, D7).
3. A listing card with no rating shows nothing (ADR-015 D10).
4. Surveys: no unread badge, no server drafts, city by hand, an idempotency key on every submit (ADR-016 D2, D6, D7, D9).
5. Booking: no countdown timer; the fulfillment step stays as built for a booking order (ADR-017 D5, D6).
6. Does the local market sell bookable variants in phase 1 at all (R30's open question)?

## 8. Phase Verification Gates
- **Entry Criteria (per task):** the previous task approved; its ADR decisions read; the mock matches the built contract keys above.
- **Exit Criteria (per epic):** `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, `npx playwright test --list` in both apps pass; e2e specs exist for each new screen in both apps and **run on the host** (`yarn test:e2e`, orchestrator); a phone-width browser check and a Zalo check are host-only; no secret or personal data in code, bundles, logs or storage.

## 9. Decisions & Progress
- 2026-12-02: the backend answered R25–R33 (backend ADR-075; [ADR-018](../adr/018-backend-answers-2026-12-02.md)): line reviews are built on `items[].id` and `GET /me/reviews?orderId=` (the §3 "R25 blocks" line is superseded); E03-T06 and E05-T02 are blocked on user decisions; survey and booking additions are authorized, not built.
- 2026-12-02: plan, ADR-015..017, Epics 03–05, R25–R33 written (autopilot run 7). Progress is recorded in the epics, not here.
