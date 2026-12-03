# Epic 04: Post-Delivery Surveys

**Status:** COMPLETE (archived 2026-12-02); APPROVED (autopilot, 2026-12-02); user decision 2026-12-02 (scope B).
**Goal:** buyers answer the survey invitations the backend creates after delivery, dismiss them, and see their answered history and shared results.
**Ownership:** `packages/ui`, `packages/shared-logic`, `apps/buyer-web`, `apps/buyer-zalo-app`; `packages/api-client` only if a task proves it needs a change.

## Reading List
- [ADR-016](../../adr/016-post-delivery-surveys-client.md)
- [Plan](../../plans/buyer-feedback-booking-plan.md) §4
- [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J10, §9
- Backend: [Feedback SAD §11, §12](../../backend-api/specs/02-11_SAD_Feedback_Management.md)
- Requests: R28, R29 accepted by backend ADR-075 and built (E16-T27, E16-T25; correction note in the ADR INDEX) ([ADR-018](../../adr/018-backend-answers-2026-12-02.md)); see [README](../README.md)


## Prerequisites and Boundaries
- Prerequisite: Epic 02 phase B tasks approved (sign-in, orders, cart, checkout).
- A task uses a provisional `*.mock.js` adapter shaped like the built contract (plan §4). It reaches `approved` with the dependency recorded; the epic gate waits for the answered requests.
- Every e2e spec runs on the host only (browsers cannot run in the sandbox); its criterion stays unticked until the orchestrator confirms it.
- Buyer-facing text is Vietnamese; routes, keys, code and documents are English.

## Tasks

- [x] **E04-T01: Survey adapters and mocks (ADR-016 D4–D7, D12, D13).** **Approved (autopilot, 2026-12-02):** [brief](E04-T01-survey-adapters.md); 17 tests. `shared-logic/src/surveys/`: pending, dismissal, survey read, submit, answered, results, receipt read; the `showIf` evaluator and answer validation (pure, tested); `surveys.mock.js`; query keys.
- [x] **E04-T02: Pending list and dismissal (ADR-016 D2, D3, D8).** **Approved (autopilot, 2026-12-02); host e2e passed at d82311a:** [brief](E04-T02-pending-surveys.md); `/surveys` in both apps, account-menu and order-page entries, stall lookup by `storeId`, dismissal behind `ConfirmDialog`.
- [x] **E04-T03: Answering form (ADR-016 D4–D7, D12).** **Approved (autopilot, 2026-12-02); host e2e passed at 5a6c4bd:** [brief](E04-T03-answering-form.md); the one-time receipt screen is built here; card on the order page, leave guard. `/surveys/:surveyId`: pages, required questions, every question type, conditions, collection notice, profile fields, refusals.
- [x] **E04-T04: Result screen, history and shared results (ADR-016 D6, D10, D11).** **Approved (autopilot, 2026-12-02); host e2e passed at 5a6c4bd:** [brief](E04-T04-history-results-own-answers.md); history, results page, own answers (provisional by account, E16-T27) and by receipt code. One-time receipt code, answered history, results page, "my answers by receipt".
- [x] **E04-T05: Epic gate (partial, autopilot 2026-12-02).** [brief](E04-T05-epic-gate.md); R28, R29 built and aligned, SAD rows updated. Host e2e confirmed at 5a6c4bd (run 11); epic archived.
- [x] **E04-T06: Survey reward code (ADR-020; backend E16-T20, E05-T08).** **Approved (autopilot, 2026-12-03):** [brief](E04-T06-survey-reward-code.md); the reward line, the code on the receipt and the answered list, a pending state with one re-read; e2e written, host run pending. Follow-up added after archive.
- [x] **E04-T07: Checkout promotion code (ADR-021; backend ADR-081, ADR-079).** **Approved (autopilot, 2026-12-03):** [brief](E04-T07-checkout-promotion-code.md); the code field on the cart and checkout summary in both apps, Vietnamese refusals, the dropped-code state, the completion `409 promotionUsageLimitReached` path and the reward shortcut; host e2e passed at fa15ec1.
- [x] **E04-T08: Cart-read promotion code (ADR-021 §5; backend ADR-081 D6, E07-T30).** **Approved (autopilot, 2026-12-03):** [brief](E04-T08-cart-read-promotion-code.md); the applied code, "Bỏ mã" and the dropped state with its reason come from the cart read and survive a reload; the per-cart memory store and "Kiểm tra lại" are gone; host e2e pending.

## Verification Gates
As Epic 03.

## Notes
- 2026-12-02: epic written (autopilot run 7).
- 2026-12-02: backend ADR-075: survey reasons (E16-T25) and the own response by account (E16-T27) are authorized, not built.
- 2026-12-02 (run 8): E04-T01 and E04-T02 approved.
- 2026-12-02 (run 9): E04-T03 approved; the answering route, the receipt screen and the order-page card exist; host e2e of E04-T03 open.
- 2026-12-02 (run 9): E04-T04 approved. The backend built E16-T25 and E16-T27 the same day: the client and mock are aligned (E04-T05), no provisional contract is left in this epic.
- 2026-12-02 (run 11): host e2e passed at 5a6c4bd (orchestrator): T03, T04 criteria ticked; every task approved; epic archived.
- 2026-12-03 (run 16): E04-T07 added as a follow-up (promotion codes built in the backend); the epic stays archived.
- 2026-12-03 (run 15): E04-T06 added as a follow-up (survey rewards built in the backend, user decision 2026-12-03); the epic stays archived.
- 2026-12-03 (run 17): E04-T08 added (the cart read carries the promotion code); the epic stays archived.
