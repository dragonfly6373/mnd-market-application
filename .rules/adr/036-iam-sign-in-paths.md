# ADR-036: IAM Sign-In Paths for the Cutover (behind a switch, default OFF)

**Status:** APPROVED (autopilot, 2026-12-04, run 39). The decisions are the user's (`/contracts/market-notes/MARKET-DECISION-2026-12-04-cutover-signin-paths.md`, Q2, Q3a, Q3b; `…-b1-b3-info.md`). Autopilot decides only the defaults marked ASSUMPTION.
**Date:** 2026-12-04
**Amends (approved bodies stay as written, RULES §10):** [ADR-004](004-web-sign-in-session.md) D3/D6 and [ADR-012](012-zalo-mini-app-sign-in.md) D2 to D5 in part, when the switch is ON; with it OFF both stand unchanged.

## 1. Decisions

| # | Item | Decision |
|---|---|---|
| D1 | **One build-time switch** | `VITE_IAM_SIGN_IN`, ON only for the exact value `true`; unset or anything else is OFF = today's store-api paths (`/auth/login`, `/auth/zalo-mini-app`), untouched. ON with an unusable issuer is not a silent fallback: sign-in reports "unavailable". Turning it ON is part of the cutover (checklist 10.3, 10.4), never before the rehearsal passes. |
| D2 | **Mini App (Q3a)** | ON: the Zalo access token (and the phone token, when the buyer agrees) are exchanged at the ABSOLUTE IAM token URL `<VITE_IAM_ISSUER>/oauth2/token` (RFC 8693, public client `VITE_IAM_MINI_APP_CLIENT_ID`, default `market-mini-app` client id confirmed by user decision 2026-12-05 (batch); no secret, no storefront key, no `Authorization`, `credentials: omit`). The IAM access token (15 minutes, no refresh and no ID token) is kept in memory only and is the bearer for store-api; then `POST /me/customer`. Renewal repeats the exchange and never asks for the phone; nothing is kept on the device (no device token on this path). |
| D3 | **Mini App errors** | `invalid_grant` (refused Zalo token, or a person IAM refuses) is the existing "account refused"; `invalid_request` with `phone_token` is "phone invalid" (continue without it); `503` is "Zalo unavailable"; `unauthorized_client`, `invalid_client`, `429`, network and malformed answers are the generic failure. The existing Vietnamese messages are reused; no new text. |
| D4 | **Web (Q3b)** | ON: the same OIDC code + PKCE flow against the IAM issuer (`VITE_OIDC_ISSUER`, client `market-web`, redirect `<origin>/auth/callback`), but the IAM ACCESS token is the store-api bearer; the ID token is not used and `/auth/login` is not called. OFF: unchanged. |
| D5 | **Self-registration (Q2)** | ON only for the buyer clients (`market-web`, the Mini App), an operator setting in IAM; the storefront does nothing for it. |
| D6 | **Settings are public** | Only names and public values (`VITE_*`); no secret. The Zalo secret key stays with IAM and store-api (ADR-001 D13). |

## 2. Deferred and parked

- Web silent renewal: IAM access tokens last 15 minutes. Today a `401` ends the web session and the buyer signs in again (unchanged); whether `market-web` gets a refresh token or silent renew is a question for IAM (E14 notes).
- The identity-link routes (`/auth/identity-link`, Q8) move to IAM at the cutover with the gateway rules; the Mini App keeps calling them as today until the operator confirms the route and host (E14 notes).
- Retiring the OFF paths happens after the cutover, with store-api's `/auth/zalo-mini-app` (store E20-T05), by a new ADR.

## 3. Backend contracts

Built, no request: IAM token exchange (IAM note 2026-12-05 (`/contracts/market-notes/IAM-NOTE-2026-12-05-mini-app-token-exchange.md`)). Open with the operator (not a MARKET-REQ): the Mini App `Origin` for `IAM_CORS_ALLOWED_ORIGINS` (read on a device; candidate `https://h5.zdn.vn`, backend ADR-053 D6, unconfirmed), the client id `market-mini-app`.

## 4. Tasks authorized

[Epic 14](../tasks/14-iam-sign-in-cutover.md): E14-T01 (Mini App), E14-T02 (web), E14-T03 (operator settings and the device check).
