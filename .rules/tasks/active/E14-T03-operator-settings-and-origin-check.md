# E14-T03 Operator Settings and the Mini App Origin Check

## Metadata
- **Owner:** not assigned and autopilot (sandbox)
- **Branch:** sandbox/main
- **Parent Epic:** [14-iam-sign-in-cutover.md](../14-iam-sign-in-cutover.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-036](../../adr/036-iam-sign-in-paths.md) D5, §3
- **Backend Contracts:** IAM notes 2026-12-04 / 2026-12-05 in `/contracts/market-notes/` (IAM ADR-006 token exchange); no MARKET-REQ
- **Prerequisites:** none
- **Status:** blocked (device check pending; settings recorded)

## Objective
Record the settings of checklist 10.3 and 10.4 and the device check for the Mini App `Origin` (in the epic and env examples). No code.

## Acceptance Criteria
- [x] Settings table in the epic and names in the env examples
- [ ] Mini App `Origin` read on a real device and given to the operator for `IAM_CORS_ALLOWED_ORIGINS` (host and device only; never guessed)

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 39)
- **Verified:** documentation only; nothing to run.
- **References Consulted:** the IAM notes above; `packages/shared-logic/src/auth/`
- **Changes:** epic 14 table; `.env.example`; `local.env.example`.
- **Blockers/Decisions:** ASSUMPTION: client id `market-mini-app`. E14-T030
- **Next:** none
