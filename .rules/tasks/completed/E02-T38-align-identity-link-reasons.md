# E02-T38 Align the identity link with the built refusal `reason`s (R24)

## Metadata
- **Owner:** not assigned, and Claude Code (autopilot run 5, 2026-12-02)
- **Branch:** sandbox/main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-014](../../adr/014-zalo-identity-link-ui.md) D8, D9; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 (J8)
- **Backend Contracts:** backend ADR-071 D1–D3, IAM SAD §16 "Refusal reasons", backend E02-T31 (completed; not deployed to mnd-dev); answers R24
- **Prerequisites:** E02-T36, E02-T37 (approved)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
Read the built `reason` on the identity-link refusals and the OTP verification refusals, drop the provisional English-message fallback of E02-T36, keep the generic text for an unknown reason, align the auth mock to the built contract, update tests. Excluded: UI copy (unchanged), other OTP routes.

## Acceptance Criteria
- [x] Each of the seven `409` reasons maps to its problem; `codeExpired` (`410`) and `invalidCode` (`400`) to expired and wrong code (new tests)
- [x] An unknown reason, or the old English message alone, is the generic `conflict` (`409`) or `failed` (`400`, `410`); no message matching remains (new test)
- [x] Mock refusals carry the built reasons; the existing flow tests still pass
- [x] Platform coverage: shared code used by `buyer-zalo-app`; no UI change
- [x] `yarn lint`, `yarn check:deps`, `yarn vitest run`, `yarn build` pass
- [x] No secrets or personal data added

## Implementation Steps
- [x] Read backend ADR-071, IAM SAD §16, MARKET-REQ R24
- [x] Hypothesis: the `reason` alone separates every case. Check: new table test plus the existing mock flow tests
- [x] Edit `identity-link.js`, `auth.mock.js`, tests; update ADR-014 D9, indexes, roadmap

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 5)
- **Verified:** see the gate results below.
- **References Consulted:** backend ADR-071, IAM SAD §16, R24 request, E02-T37 brief.
- **Changes:** `packages/shared-logic/src/auth/identity-link.js`, `identity-link.test.js`, `mocks/auth.mock.js`; ADR-014 D9, ADR INDEX, QUICK-REFERENCE, SAD, epic, roadmap.
- **Blockers/Decisions:** ASSUMPTION: a `400` without `invalidCode` on completion is now a generic failure (was "wrong code"), and a `410` without `codeExpired` likewise. Backend ADR-071 D5 assumption (OTP reasons shared by every OTP route) is the backend's, unconfirmed. Not deployed to mnd-dev, so the live check is host-only.
- **Next:** roadmap pick.
