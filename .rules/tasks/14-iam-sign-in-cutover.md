# Epic 14: IAM Sign-In Paths for the Cutover

**Status:** OPEN for operation: T01 and T02 built (autopilot run 39); the switch stays OFF until the cutover rehearsal passes (T03 is operator work)
**Phase:** F
**Goal and ownership:** both apps can sign in through IAM behind `VITE_IAM_SIGN_IN` (default OFF), so the cutover is a configuration change.
**Reading list:** [ADR-036](../adr/036-iam-sign-in-paths.md); [processing summary](../specs/IAM_SIGN_IN_PROCESSING_SUMMARY.md) (holds the plan); IAM notes in `/contracts/market-notes/` (cutover checklist 10.3, 10.4; Mini App token exchange)
**Prerequisites and boundaries:** none in code. Out of scope: retiring the store-api paths, identity-link routes at IAM.

## Tasks

- [x] E14-T01: Mini App sign-in through IAM (D1 to D3). [brief](completed/E14-T01-mini-app-iam-sign-in.md)
- [x] E14-T02: buyer web on the IAM access token (D1, D4). [brief](completed/E14-T02-web-iam-access-token.md)
- [x] E14-T04: buyer web renews the IAM access token with the rotating refresh token ([ADR-037](../adr/037-web-iam-token-renewal.md)). [brief](completed/E14-T04-web-token-renewal.md)
- [x] E14-T05: buyer-web image build arguments for the IAM path (host-only: docker build). [brief](completed/E14-T05-web-image-iam-build-args.md)
- [ ] E14-T03: operator settings and the Mini App `Origin` device check (below); the settings are recorded, the device check is host-only. [brief](active/E14-T03-operator-settings-and-origin-check.md)

## Operator settings for the rehearsal (checklist 10.3 and 10.4; names only)

| Where | Setting | Value |
|---|---|---|
| buyer-web build | `VITE_IAM_SIGN_IN` | `true` at the cutover; unset or `false` = today |
| buyer-web build | `VITE_OIDC_ISSUER`, `VITE_OIDC_CLIENT_ID` | the IAM issuer (its own host name), `market-web` |
| buyer-zalo-app build | `VITE_IAM_SIGN_IN` | `true` at the cutover |
| buyer-zalo-app build | `VITE_IAM_ISSUER` | the IAM issuer, absolute `https` (the token URL is `<issuer>/oauth2/token`) |
| buyer-zalo-app build | `VITE_IAM_MINI_APP_CLIENT_ID` | the registered Mini App client id; default `market-mini-app` (confirmed by user decision 2026-12-05, batch) |
| buyer-web image | `--build-arg` `VITE_IAM_SIGN_IN`, `VITE_OIDC_ISSUER`, `VITE_OIDC_CLIENT_ID` | as the web build rows above; empty = OFF (E14-T05) |
| IAM | `IAM_CORS_ALLOWED_ORIGINS` | the exact Mini App `Origin` (device check below) |
| IAM | `IAM_ZALO_MINI_APP_ENABLED`, `IAM_ZALO_MINI_APP_SECRET_KEY` | on; same Zalo key as store-api, rotated at the start (P2) |
| IAM | `IAM_SELF_REGISTRATION_ENABLED`; client flags | on, for `market-web` and the Mini App client only |
| IAM | client `market-web` | redirect `<origin>/auth/callback`, no post-logout URI; `aud` includes `store-api` |

**Device check for the Mini App `Origin`:** on a real device with a build pointed at the rehearsal IAM, open the Mini App's web view inspector (or the IAM gateway access log) and read the `Origin` header of the `POST /oauth2/token` preflight and request. Give that exact value (no wildcard) to the operator for `IAM_CORS_ALLOWED_ORIGINS`. Do not guess it; `https://h5.zdn.vn` is only the candidate of backend ADR-053 D6. Status: PENDING, host and device only.

## Verification Gates
`yarn lint`, `yarn check:deps`, scoped vitest (`--maxWorkers=2`), `yarn build` (Mini App with the switch ON and OFF, web), no e2e spec changed (`playwright test --list` not needed). Full suite: not run (scoped per testing plan).

## Notes
- 2026-12-05 (run 40): user decisions 2026-12-05 (batch) confirm the client id `market-mini-app` (item 7) and web renewal (item 11); ADR-037, T04, T05 built. Host-only: docker build of the web image with the three build ARGs; Playwright sign-in e2e (stub now serves the refresh grant).
- 2026-12-04 (run 39): ADR-036 and T01, T02 built; T03 recorded, device check pending the rehearsal.
