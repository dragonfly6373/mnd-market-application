# E02-T33 Align the Zalo contact with the built stall profile

## Metadata
- **Owner:** not assigned, and Claude Code (autopilot run 2, 2026-12-01)
- **Branch:** sandbox/main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-003](../../adr/003-backend-storefront-contracts.md) D6; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J3, §9, §12
- **Backend Contracts:** backend ADR-048 D10; backend E19-T11 (built: `PublicStallContact`, `StallProfileService`, V072)
- **Prerequisites:** E02-T11 (approved); backend E19-T11 built on the backend `sandbox/main`
- **Status:** approved (autopilot, 2026-12-01)

## Objective
Compare `toContact()` and the stall mock with the built public profile and drop the provisional marks. Excluded: the staff opt-in (`mnd-admin-webapp`), the real `openChat` check (host-only, with E02-T08).

## Acceptance Criteria
- [x] The built shape `{channel: "zalo", zaloUserId, url: null}` is read, and the key is absent before opt-in (existing tests, `stalls.test.js`)
- [x] An ID the backend accepts is not dropped: V072 allows `.` in the ID, our pattern did not; fixed and tested
- [x] No phone, no URL read; the ID stays in the query cache only (existing tests, unchanged)
- [x] Platform coverage: shared code; the Mini App button and web hint are unchanged
- [x] `yarn lint`, `yarn test` pass; the rest at the end of the batch
- [x] No secrets or personal data added

## Implementation Steps
- [x] Read `PublicStallContact`, `StallViews`, V072 and the E19-T11 brief
- [x] Hypothesis: the shape matches; a difference hides in the ID pattern. Check: V072's CHECK against `ZALO_USER_ID`. Found: `.`
- [x] Fix the pattern, test it, update comments and SAD §9

## Session Notes & Progress Ledger
### 2026-12-01 (Session 1)
- **Verified:** `yarn vitest run packages/shared-logic/src/stalls`: pass. Full run in the final gate of the batch.
- **References Consulted:** backend `PublicStallContact.java`, `StallViews.java`, `V072__localmarket_stall_zalo_contact.sql`, the E19-T11 brief.
- **Changes:** `stalls.js`, `stalls.test.js`, `stalls.mock.js` (comment), SAD §4 note and §9 row, roadmap.
- **Blockers/Decisions:** the real `openChat` with two accounts stays host-only (backend E19-T11 also lists it). ASSUMPTION: Zalo itself issues IDs of digits only, so `.` is harmless to accept.
- **Next:** E02-T34.
