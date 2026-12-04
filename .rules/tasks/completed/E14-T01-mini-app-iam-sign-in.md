# E14-T01 Mini App Sign-In Through IAM

## Metadata
- **Owner:** not assigned and autopilot (sandbox)
- **Branch:** sandbox/main
- **Parent Epic:** [14-iam-sign-in-cutover.md](../14-iam-sign-in-cutover.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-036](../../adr/036-iam-sign-in-paths.md) D1 to D3
- **Backend Contracts:** IAM notes 2026-12-04 / 2026-12-05 in `/contracts/market-notes/` (IAM ADR-006 token exchange); no MARKET-REQ
- **Prerequisites:** none
- **Status:** approved (autopilot, 2026-12-04; the switch is OFF by default)

## Objective
buyer-zalo-app and shared-logic: exchange the Zalo token (and phone token) at the absolute IAM token URL behind `VITE_IAM_SIGN_IN`; excludes retiring `/auth/zalo-mini-app`.

## Acceptance Criteria
- [x] ON: exchange request is the documented form, no secret, no storefront key, IAM token is the store bearer, `/auth/zalo-mini-app` not called (`iam-sign-in.test.js`, Mini App `SignIn.test.jsx`)
- [x] Errors map to the existing Vietnamese messages (table test over every documented IAM error)
- [x] OFF (unset, `false`, no config): unchanged route (`iam-sign-in.test.js` 'OFF')
- [x] Renewal never asks for the phone; nothing stored; no token in URL or log
- [x] Configuration names in `apps/buyer-zalo-app/.env.example` and `local.env.example`
- [ ] Real device check: host only (T03)

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 39)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; vitest `packages/shared-logic/src/auth`, `apps/buyer-zalo-app/src/pages/SignIn.test.jsx` passed (--maxWorkers=2); Mini App build with the switch ON OK. Full suite: not run (scoped per testing plan).
- **References Consulted:** the IAM notes above; `packages/shared-logic/src/auth/`
- **Changes:** new `auth/iam-sign-in.js` and test; `signInWithZalo` dispatches on `zalo.iam.enabled`; `resolveIamSignInConfig`; `main.jsx` of the Mini App.
- **Blockers/Decisions:** ASSUMPTION: client id `market-mini-app`. E14-T010
- **Next:** none
