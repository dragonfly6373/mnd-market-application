# E14-T02 Buyer Web on the IAM Access Token

## Metadata
- **Owner:** not assigned and autopilot (sandbox)
- **Branch:** sandbox/main
- **Parent Epic:** [14-iam-sign-in-cutover.md](../14-iam-sign-in-cutover.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-036](../../adr/036-iam-sign-in-paths.md) D1, D4
- **Backend Contracts:** IAM notes 2026-12-04 / 2026-12-05 in `/contracts/market-notes/` (IAM ADR-006 token exchange); no MARKET-REQ
- **Prerequisites:** none
- **Status:** approved (autopilot, 2026-12-04; the switch is OFF by default)

## Objective
buyer-web: with `VITE_IAM_SIGN_IN=true` the OIDC callback hands over the IAM ACCESS token, which is the store-api bearer; `/auth/login` is not called.

## Acceptance Criteria
- [x] ON: no `/auth/login`, bearer is the access token, nothing in DOM, storage or logs (`SignIn.test.jsx`)
- [x] ON without an access token: explained failure, no session
- [x] OFF: all existing sign-in tests unchanged and passing
- [x] No new dependency; `yarn build` OK

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 39)
- **Verified:** `yarn lint`, `yarn check:deps`, `apps/buyer-web/src/pages/SignIn.test.jsx` passed; web build OK. e2e not changed. Full suite: not run (scoped per testing plan).
- **References Consulted:** the IAM notes above; `packages/shared-logic/src/auth/`
- **Changes:** `oidc.js` (`iamAccessToken` option), `sign-in.js`, `AuthCallbackPage.jsx`, `main.jsx`, shared `completeIamSignIn`.
- **Blockers/Decisions:** ASSUMPTION: client id `market-mini-app`. E14-T020
- **Next:** none
