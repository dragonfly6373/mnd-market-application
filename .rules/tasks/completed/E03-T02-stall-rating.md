# E03-T02 Stall rating

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [03-reviews-and-seller-rating.md](03-reviews-and-seller-rating.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-015](../../adr/015-reviews-and-seller-rating-client.md) D3, D11; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J9
- **Backend Contracts:** built `GET /stores/{storeId}/rating-summary` (`SellerRatingController`; admits the storefront key, `IamSecurityConfiguration`); `storeId` from the built `PublicStallProfile`
- **Prerequisites:** E03-T01 (approved)
- **Status:** approved (autopilot, 2026-12-02), e2e criterion open

## Objective
`Stars` and `RatingSummary` in `packages/ui`; the stall page of both apps shows the stall's rating under the header. Exclusions: the listing card (E03-T06), per-star bars.

## Acceptance Criteria
- [x] The stall page reads the summary with the profile's `storeId` and shows the average (`4,5`) and count, one accessible name "4,5 trên 5, 37 đánh giá" (web and Zalo page tests; `Rating.test.jsx`).
- [x] Empty: a stall nobody rated says "Chưa có đánh giá", no stars. Error: a failed read hides the block and keeps the page (tests). Offline: the block is simply absent; the page's own states are unchanged.
- [x] Platform coverage: e2e specs added in `apps/buyer-web/e2e/stall.spec.js` and `apps/buyer-zalo-app/e2e/stall.spec.js` (phone width, axe, no sideways scroll); **PASSED on host e2e at 71bf950 (orchestrator 2026-12-02): buyer-web 90/90, buyer-zalo-app 37/37.**
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (59 files, 590 tests), `yarn build`, `npx playwright test --list` (web 68, Zalo 27).
- [x] No secrets or personal data: only aggregates; no reviewer data.

## Implementation Steps
- [x] Read the stall pages, `StallHeader`, the stall e2e specs and the icon list.
- [x] Hypothesis: the summary is optional decoration, so a query failure must not reach the page's error states.
- [x] Implement `Rating.jsx`, `_rating.scss`, icons `star`, `star-half-full`, `star-outline`, page wiring; tests; e2e specs.
- [x] Run the gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 7)
- **Verified:** `yarn vitest run --maxWorkers=2` 59 files, 590 tests pass (12 new); lint, deps, build clean; `playwright test --list` web 68, Zalo 27. No browser: e2e and the phone-width check are host-only.
- **References Consulted:** ADR-015; the built `SellerRatingController.storeSummary`; mock seeded with 37 ratings for `st_mock_lunch`.
- **Changes:** `packages/ui/src/components/Rating.jsx` (+test), `styles/_rating.scss`, `index.js`, `styles/icons.scss`; both `StallPage.jsx` and their tests; both `e2e/stall.spec.js`.
- **Blockers/Decisions:** ASSUMPTION (ADR-015 D3): average and count only. Stars round to the nearest half.
- **Next:** E03-T03 seller rating on the order detail.
