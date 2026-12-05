# E14-T04 Buyer Web Token Renewal on the IAM Path

## Metadata
- **Owner:** not assigned and autopilot (sandbox)
- **Branch:** sandbox/main
- **Parent Epic:** [14-iam-sign-in-cutover.md](../14-iam-sign-in-cutover.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-037](../../adr/037-web-iam-token-renewal.md) D1 to D8
- **Backend Contracts:** IAM note `IAM-NOTE-2026-12-05-market-web-refresh-token.md` (copied to `.rules/input/`); no MARKET-REQ
- **Prerequisites:** E14-T02 (approved)
- **Status:** approved (autopilot, 2026-12-05)

## Objective
buyer-web renews the IAM access token with the rotating `market-web` refresh token behind `VITE_IAM_SIGN_IN` (shared-logic `iam-web-renewal.js`, api-client `renewAccessToken`). Excludes the admin and system clients.

## Acceptance Criteria
- [x] Documented request; rotated token stored from every response (vitest)
- [x] One renewal in flight; concurrent requests share it and retry once (vitest)
- [x] `invalid_grant` and network failure end the session; 429/503 keep it (vitest)
- [x] Switch OFF: no renewer, old 401 behavior (vitest; `SignIn.test.jsx` and the buyer-web page tests unchanged and passing)
- [x] Refresh token in memory only; no `offline_access`
- [x] Web sign-in e2e stub serves the refresh grant (not run: host-only e2e)

## Session Notes & Progress Ledger
### 2026-12-05 (Session 1, run 40)
- **Verified:** `yarn lint`, `yarn check:deps`, `yarn workspace @mnd-market/buyer-web build` OK; vitest `packages/shared-logic/src/auth`, `packages/api-client`, `apps/buyer-web/src/pages` (--maxWorkers=2) passed. Playwright e2e: skipped (host-only). Full suite: not run (scoped per testing plan).
- **References Consulted:** IAM note 2026-12-05; ADR-036; `session-store.js`; `client.js`
- **Changes:** `iam-web-renewal.js` (+ test), `client.js` (`renewAccessToken`), `storefront-api.js`, `oidc.js`, `sign-in.js`, `AuthCallbackPage.jsx`, `main.jsx`, `e2e/oidc-issuer.js`.
- **Blockers/Decisions:** ASSUMPTION: refresh lifetimes (idle 8 h, absolute 7 d) are IAM configuration, unconfirmed. Sign-out revoke (D8) is added by autopilot from the IAM note's sign-out section.
- **Next:** none
