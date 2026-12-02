# E03-T01 Feedback adapters and mocks

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [03-reviews-and-seller-rating.md](../03-reviews-and-seller-rating.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-015](../../adr/015-reviews-and-seller-rating-client.md) D2, D3, D4, D5, D7, D8, D9, D11; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J9, §9; [plan](../../plans/buyer-feedback-booking-plan.md) §3
- **Backend Contracts:** [Feedback SAD](../../backend-api/specs/02-11_SAD_Feedback_Management.md) §6, §11.6; built `ReviewController`, `SellerRatingController`, `ProductReviewController`, `ReviewReportController`, `HelpfulVoteController`; open R25, R26, R27 (`/contracts/backend-requests/`)
- **Prerequisites:** Epic 02 order and session code (approved)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
Data layer for scope A in `packages/shared-logic`: adapters, validation, query keys, hooks and a mock of the built routes. No UI (E03-T02 onward). Exclusions: listing rating (E03-T06), order-line keys (E03-T04, R25).

## Acceptance Criteria
- [x] Store and product summaries, seller rating read/write/edit/withdraw, product reviews, review write/edit/withdraw, helpful vote and report call the built routes with the built keys (`feedback.test.js`, 16 tests).
- [x] Error, empty and refusal states: a `404` seller rating is `null`; refusals map to `FeedbackProblem` by status and by the additive `reason` of R27 when present, never by message text.
- [ ] Platform coverage: not applicable (no screen); e2e specs arrive with the screens (E03-T02..T05).
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (58 files, 578 tests), `yarn build`, `npx playwright test --list` (web 66, Zalo 26) pass.
- [x] No secrets or personal data: review text and notes are not logged or stored; a public review has no reviewer key (a test feeds `customerId` and `reviewer` and sees them dropped).

(The platform criterion is "not applicable" and stays unticked on purpose.)

## Implementation Steps
- [x] Read the built controllers and DTOs (feedback module) and the order and mock patterns.
- [x] Hypothesis: the mock mirrors the built refusals, so the client's status mapping holds before R27; the adapters accept the additive `reason`.
- [x] Implement `feedback/ratings.js`, `reviews.js`, `refusals.js`, `mocks/feedback.mock.js`, exports.
- [x] Run the gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 7)
- **Verified:** `yarn -s vitest run --maxWorkers=2` 58 files, 578 tests pass (16 new); `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; `npx playwright test --list` web 66 tests in 11 files, Zalo 26 in 10. MemAvailable 5.4 GiB at the check. No e2e run (host-only); no screen yet.
- **References Consulted:** ADR-015; built `ReviewService`, `SellerRatingService`, `ReviewReportService`, `HelpfulVoteService`, `IamSecurityConfiguration` (rating summary admits a key; the writes need a person).
- **Changes:** `packages/shared-logic/src/feedback/{ratings,reviews,refusals}.js`, `feedback.test.js`; `src/mocks/feedback.mock.js`, `mocks/index.js`, `index.js`.
- **Blockers/Decisions:** R25 (line ID: the mock reads `orderItemId` as `<orderId>:<variantId>`), R26, R27 open. The built `404` of a seller rating cannot tell an unknown order from an unrated one, so both are "none".
- **Next:** E03-T02 stall rating UI.
