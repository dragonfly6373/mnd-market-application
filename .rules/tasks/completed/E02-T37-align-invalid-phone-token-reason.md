# E02-T37 Align the phone-token refusal with the built `reason` (R23)

## Metadata
- **Owner:** not assigned, and Claude Code (autopilot run 4, 2026-12-02)
- **Branch:** sandbox/main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-012](../../adr/012-zalo-mini-app-sign-in.md) D2; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 (Zalo sign-in)
- **Backend Contracts:** backend ADR-070 D1–D3 (backend E02-T30, approved 2026-12-01, not deployed to mnd-dev); answers R23
- **Prerequisites:** E02-T32 (approved)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
The built `POST /auth/zalo-mini-app` refuses a bad phone token with `400 VALIDATION_ERROR`, message `invalidPhoneToken` and `reason: invalidPhoneToken`. Read the reason and drop E02-T32's interim rule that any `400` after a phone token is that refusal. Excluded: the identity-link route (already reads the reason), R24.

## Acceptance Criteria
- [x] A `400` with `reason: invalidPhoneToken` is the phone refusal (existing test, mock now sends the reason)
- [x] A `400` without that reason is a plain failure, not a phone refusal (new test)
- [x] Platform coverage: shared code, used by `buyer-zalo-app`; no UI change
- [x] `yarn lint`, `yarn check:deps`, `yarn vitest run`, `yarn build` pass
- [x] No secrets or personal data added

## Implementation Steps
- [x] Read backend ADR-070 and E02-T30
- [x] Hypothesis: `hasReason` matches the built shape and the any-`400` rule is no longer needed. Check: the old `hasCode` check would not match a reason (it failed in the first run, so `hasReason` is needed)
- [x] Change `exchange()` in `zalo-sign-in.js`, the mock, add the test

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 4)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn vitest run --maxWorkers=2` 57 files, 556/556 passed; `yarn build` pass. `yarn test:e2e` SKIPPED (Playwright Chromium not installed).
- **References Consulted:** backend ADR-070, backend E02-T30 brief; `ApiRequestError.hasReason`.
- **Changes:** `packages/shared-logic/src/auth/zalo-sign-in.js`, `mocks/auth.mock.js`, `zalo-sign-in.test.js`; roadmap, ADR index.
- **Blockers/Decisions:** none. R23 answered. The backend moved R24 into its `input/` (our `/contracts` copy went to `processed/`); no ADR or task yet.
- **Next:** roadmap pick.
