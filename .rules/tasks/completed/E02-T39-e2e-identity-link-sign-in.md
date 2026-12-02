# E02-T39 Bring the Mini App e2e sign-in spec in line with the identity link (ADR-014)

## Metadata
- **Owner:** not assigned, and Claude Code (autopilot run 6, 2026-12-02)
- **Branch:** sandbox/main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-014](../../adr/014-zalo-identity-link-ui.md); [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 (J8)
- **Backend Contracts:** none new (the e2e mock of built backend E02-T26 already serves `POST /auth/identity-link`)
- **Prerequisites:** E02-T36, E02-T38 (approved)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
The host gate `yarn test:e2e` failed at `656b46f`: `buyer-zalo-app/e2e/sign-in.spec.js:72` still expected the notice "Số điện thoại đã gắn với tài khoản khác", which E02-T36 replaced with the identity-link offer. Fix the spec only. Excluded: production code.

## Acceptance Criteria
- [x] The stale test asserts the offer (signed-in notice, h2, "Gửi mã xác nhận", "Để sau"), no overflow, axe, screenshot; "Để sau" returns to `/cart` (spec written; run is host-only)
- [x] A new test: "Gửi mã xác nhận" reaches the "Nhập mã xác nhận" step on the existing mock (no new production code)
- [x] No other e2e spec in either app has stale text or flows from E02-T36..T38 (grep of the old notice text and the taken-phone token across both `e2e/` folders: only this spec)
- [x] `playwright test --list` loads in both apps (zalo 26 tests, web 66); `yarn lint`, `yarn check:deps`, `yarn vitest run` (562 passed), `yarn build` pass
- [ ] The e2e run itself: host-only, the orchestrator re-runs `yarn test:e2e` (browsers cannot run in this container)
- [x] No secrets or personal data added

## Implementation Steps
- [x] Read ADR-014, the T36/T38 briefs, the spec, `SignInPage.jsx`, `IdentityLink.jsx`, `auth.mock.js`
- [x] Rewrite the failing test; add the code-step test
- [x] Run the gates

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 6)
- **Verified:** `npx playwright test --list` in both apps; `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, all passing. MemAvailable 5.8 GiB. e2e execution: host-only, orchestrator re-runs `yarn test:e2e`.
- **References Consulted:** ADR-014, E02-T36/T38 briefs, `SignInPage.jsx`, `IdentityLink.jsx`, `auth.mock.js`.
- **Changes:** `apps/buyer-zalo-app/e2e/sign-in.spec.js` only.
- **Blockers/Decisions:** no production bug found by reading. ASSUMPTION: the new code-step test passes on the host. The 60 s resend cooldown does not matter (one request per test, each test has a fresh mock).
- **Next:** orchestrator host run.

### 2026-12-02 (maintenance, run 11): flaky `discovery.spec.js:47`
- **Cause:** the search request is debounced; the spec read `testInfo.api` right after the UI change. Fix: `expect.poll` on the request log in `buyer-web/e2e/discovery.spec.js` (two reads), `buyer-web/e2e/stall.spec.js` (stall listings, rating summary), `buyer-zalo-app/e2e/clusters-nearby.spec.js` (nearby call); `buyer-zalo-app/e2e/discovery.spec.js` reads the log after its poll. Other reads follow a visible UI result of the same request or assert absence. Verified: `yarn lint`, `playwright test --list` web 90, Zalo 37; host re-run pending.

- **2026-12-02 (run 12):** flake fix confirmed on host at dcfd67d, orchestrator 2026-12-02: buyer-web 90/90, buyer-zalo-app 37/37; the formerly flaky specs repeated 3x pass (web 60/60, Mini App 15/15).
