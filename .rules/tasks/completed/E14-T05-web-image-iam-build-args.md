# E14-T05 buyer-web Image IAM Build Arguments

## Metadata
- **Owner:** not assigned and autopilot (sandbox)
- **Branch:** sandbox/main
- **Parent Epic:** [14-iam-sign-in-cutover.md](../14-iam-sign-in-cutover.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-037](../../adr/037-web-iam-token-renewal.md) D1
- **Backend Contracts:** IAM note `IAM-NOTE-2026-12-05-market-web-refresh-token.md` (copied to `.rules/input/`); no MARKET-REQ
- **Prerequisites:** E14-T02 (approved)
- **Status:** approved (autopilot, 2026-12-05; the image build is checked on the host)

## Objective
`apps/buyer-web/Dockerfile` declares `VITE_IAM_SIGN_IN`, `VITE_OIDC_ISSUER`, `VITE_OIDC_CLIENT_ID` as build ARGs (default empty = OFF), documented in `local.env.example`. `VITE_IAM_ISSUER` and `VITE_IAM_MINI_APP_CLIENT_ID` are Mini App only and not declared.

## Acceptance Criteria
- [x] The three ARGs declared with empty defaults; current image unchanged
- [x] Documented in the Dockerfile header and `local.env.example`
- [ ] `docker build` with and without the ARGs: host-only (no Docker here)

## Session Notes & Progress Ledger
### 2026-12-05 (Session 1, run 40)
- **Verified:** `yarn lint` OK. `docker build`: skipped, host-only (no Docker in the sandbox). Full suite: not run (scoped per testing plan).
- **References Consulted:** `storefront-config.js`, `main.jsx` (web reads only the three variables)
- **Changes:** `apps/buyer-web/Dockerfile`, `local.env.example`.
- **Blockers/Decisions:** host-only: docker build.
- **Next:** none
