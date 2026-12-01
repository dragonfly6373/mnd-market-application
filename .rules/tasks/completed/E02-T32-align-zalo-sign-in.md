# E02-T32 Align the Mini App sign-in with the built route and backend ADR-068

## Metadata
- **Owner:** not assigned, and Claude Code (autopilot run 2, 2026-12-01)
- **Branch:** sandbox/main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-012](../../adr/012-zalo-mini-app-sign-in.md) D2–D5; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J8, §9, §11
- **Backend Contracts:** [backend ADR-068](../../backend-api/adr/068-zalo-mini-app-session-bearer.md) D1–D7; backend ADR-049 D2, D3; IAM SAD §16; built `ZaloMiniAppService`, `ZaloMiniAppLoginRequest`, `HttpZaloMiniAppClient` (backend E02-T25); answers R20; opens R23
- **Prerequisites:** E02-T09 (approved); backend E02-T25 built on the backend `sandbox/main`
- **Status:** approved (autopilot, 2026-12-01)

## Objective
Compare `signInWithZalo()`, `renewZaloSession()` and `auth.mock.js` with the built route; remove the provisional marks and fix the differences. Excluded: the live Zalo run (host-only, E02-T08), the identity link (backend E02-T26; later task), `deviceLabel` (optional, not sent).

## Acceptance Criteria
- [x] Every `AUTHENTICATED` answer yields a session, also without a verified phone and with `accountLinkAvailable`; an answer without a token is a failure (test)
- [x] A phone token upgrades a kept unverified device in place: no new device token, the kept one stays (test; ADR-068 D2)
- [x] The built phone refusal (`400 VALIDATION_ERROR`, message `invalidPhoneToken`) maps to `phone-invalid`; the mock sends that shape (test)
- [x] Renewal is the same call with the kept token and no prompt (existing tests, unchanged)
- [x] Platform coverage: shared code and the Mini App pages, unchanged UI; Mini App tests pass
- [x] `yarn lint`, `yarn test` pass; the rest at the end of the batch
- [x] No token logged or stored beyond ADR-012 D3

## Implementation Steps
- [x] Read ADR-068 and the built service, request and Zalo client
- [x] Hypothesis: the client already matches the happy paths; the drift is in error shapes. Check: compare the built exceptions with `exchange()`. Found: `invalidPhoneToken` is a message, not a code
- [x] Fix `exchange()` and the mock; add two tests; update SAD, ADR INDEX, roadmap; write R23

## Session Notes & Progress Ledger
### 2026-12-01 (Session 1)
- **Verified:** `yarn vitest run packages/shared-logic/src/auth apps/buyer-zalo-app`: 11 files, 78 tests passed. Full run in the final gate of the batch.
- **References Consulted:** backend ADR-068, the contract note, `ZaloMiniAppService.java`, `ZaloMiniAppLoginRequest.java`, `HttpZaloMiniAppClient.java`, `AuthController.java`, IAM SAD §16.
- **Changes:** `zalo-sign-in.js`, `auth.mock.js`, `zalo-sign-in.test.js`, SAD, ADR INDEX, roadmap; `/contracts/backend-requests/MARKET-REQ-2026-12-01-invalid-phone-token-code.md` (R23).
- **Blockers/Decisions:** ASSUMPTION: a `400` after a phone token was sent is always the phone refusal (the other `400`s, a blank or oversized token, cannot come from our client). The fixed 13-minute renewal stays; `sessionExpiresAt` is not used yet. The `404` the route returns while `IAM_ZALO_MINI_APP_ENABLED` is off is shown as a generic failure.
- **Next:** E02-T33.
