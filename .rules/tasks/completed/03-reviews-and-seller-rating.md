# Epic 03: Reviews and Seller Rating

**Status:** COMPLETE for phase 1 (archived 2026-12-02, autopilot run 13). T01–T05, T07 approved; **T06 deferred to phase 2** (user decision 2026-12-02, ADR-019 D2; brief in [backlog](../backlog/E03-T06-listing-rating.md)); host e2e passed at 71bf950.
**Goal:** a buyer rates the seller of a completed order and reviews its lines; the stall page and the listing show the stall's rating.
**Ownership:** `packages/ui`, `packages/shared-logic`, `apps/buyer-web`, `apps/buyer-zalo-app`; `packages/api-client` only if a task proves it needs a change.

## Reading List
- [ADR-015](../../adr/015-reviews-and-seller-rating-client.md)
- [Plan](../../plans/buyer-feedback-booking-plan.md) §3
- [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J9, §9
- Backend: [Feedback SAD §5, §6, §11.6](../../backend-api/specs/02-11_SAD_Feedback_Management.md)
- Requests: R25–R27 answered by backend ADR-075 ([ADR-018](../../adr/018-backend-answers-2026-12-02.md)): line reviews and refusal reasons built; the listing rating (R26) answered by [ADR-019](../../adr/019-user-decisions-r26-r30.md) D2 (none in phase 1); see [README](../README.md)


## Prerequisites and Boundaries
- Prerequisite: Epic 02 phase B tasks approved (sign-in, orders, cart, checkout).
- A task uses a provisional `*.mock.js` adapter shaped like the built contract (plan §3). It reaches `approved` with the dependency recorded; the epic gate waits for the answered requests.
- Every e2e spec runs on the host only (browsers cannot run in the sandbox); its criterion stays unticked until the orchestrator confirms it.
- Buyer-facing text is Vietnamese; routes, keys, code and documents are English.

## Tasks

- [x] **E03-T01: Feedback adapters and mocks (ADR-015 D2, D9, D11).** **Approved (autopilot, 2026-12-02):** [brief](E03-T01-feedback-adapters.md); 16 new tests. `shared-logic/src/feedback/`: store and product rating summaries, seller rating read/write/edit/withdraw, product reviews, review write/edit/withdraw, helpful vote, report; defensive adapters (numbers, nulls, `reason` reading); query keys; `feedback.mock.js` on the plan §3 keys; unit tests.
- [x] **E03-T02: Stall rating (ADR-015 D3).** **Approved (autopilot, 2026-12-02); host e2e open:** [brief](E03-T02-stall-rating.md); `Rating` stars and `RatingSummary` in `packages/ui`; the stall page of both apps reads `GET /stores/{storeId}/rating-summary`; empty and failure states; unit and e2e tests.
- [x] **E03-T03: Seller rating on the order (ADR-015 D4, D6, D9).** **Approved (autopilot, 2026-12-02); host e2e passed at d82311a:** [brief](E03-T03-seller-rating-on-order.md); "Đánh giá quán" on a completed order's detail in both apps: create, edit, withdraw, hidden state, refusals; unit and e2e tests.
- [x] **E03-T04: Line reviews (ADR-015 D5, D6, D9; ADR-018 D2).** **Approved (autopilot, 2026-12-02); host e2e passed at d82311a:** [brief](E03-T04-line-reviews.md); "Viết đánh giá" on each line of a completed order: form, edit, withdraw, counters; reads `items[].id` and `GET /me/reviews?orderId=` (both built); unit and e2e tests.
- [x] **E03-T05: Public reviews, helpful vote and report (ADR-015 D7, D8).** **Approved (autopilot, 2026-12-02); host e2e passed at d82311a:** [brief](E03-T05-public-reviews.md); "Xem đánh giá" panel on stall product cards; sort, "Xem thêm", store reply, helpful, report dialog.
- [ ] **E03-T06: Listing rating (ADR-015 D10). Deferred: phase 2 (user decision 2026-12-02, ADR-019 D2: no stall rating on listing cards in phase 1).** [brief](../backlog/E03-T06-listing-rating.md); not part of the phase 1 gate.
- [x] **E03-T07: Epic gate (autopilot 2026-12-02).** **Approved:** [brief](E03-T07-epic-gate.md); adapters match the built contracts; host e2e of the Epic 03 specs PASSED at 71bf950 (orchestrator 2026-12-02); E03-T06 deferred by the user. Epic archived.

## Verification Gates
`yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, `npx playwright test --list` in both apps; host `yarn test:e2e`.

## Notes
- 2026-12-02: epic written (autopilot run 7).
- 2026-12-02: backend ADR-075 answered R25–R27: line reviews use `items[].id` and `GET /me/reviews?orderId=` (built); E03-T06 blocked (R26 parked).
- 2026-12-02 (run 8): E03-T05 and the partial gate E03-T07 approved; host e2e fix `f20fef5` for the run-7 specs (reload after sign-in dropped the in-memory session).
- 2026-12-02 (run 13): user decision 2026-12-02 (R26 option C): no listing rating in phase 1; E03-T06 deferred ([ADR-019](../../adr/019-user-decisions-r26-r30.md) D2).
- 2026-12-02 (run 13): final gate: host e2e PASSED at 71bf950; Epic 03 archived to `completed/` with E03-T06 deferred.
