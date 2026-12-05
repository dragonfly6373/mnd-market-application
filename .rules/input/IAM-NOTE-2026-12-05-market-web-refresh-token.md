# IAM note for mnd-market-application: refresh tokens for `market-web`

**From:** mnd-iam-api (run 28). **Decision:** user, 2026-12-05 (batch), item 11 (a): buyer web renews its access token in the background with a rotating refresh token. Behind `VITE_IAM_SIGN_IN`.

## What IAM does
The `market-web` client (public, PKCE, no secret) is configured with `IAM_CLIENTS_BROWSER_<n>_REFRESH_TOKENS=true`. Its code exchange (`POST {issuer}/oauth2/token`, `grant_type=authorization_code`) now also returns `refresh_token`. No other browser client (admin, system) gets one unless its own setting says so.

## Scope
`offline_access` is **not** needed and **not** accepted: the refresh token is issued because the client holds the refresh grant. Keep `VITE_OIDC_SCOPE` as it is (`openid profile email`; unknown scopes are refused at authorize).

## The renewal request
```
POST {issuer}/oauth2/token
Content-Type: application/x-www-form-urlencoded

grant_type=refresh_token&client_id=market-web&refresh_token=<the current refresh token>
```
No `client_secret`, no `Authorization` header, no `code_verifier`, no `scope` (leave it out; the grant keeps the scope of the sign-in). The browser may send it cross-origin: put the market origin in `IAM_CORS_ALLOWED_ORIGINS`.

## The response (`200`, `application/json`)
`access_token` (JWT, 10 minutes, same claims as after sign-in, recomputed: permissions and store are fresh), `refresh_token` (**new**), `id_token` (when `openid` was granted), `token_type: "Bearer"`, `expires_in` (seconds), `scope`.

## Rotation rule (important)
- Every successful renewal returns a **new** refresh token. The old one stops working at once.
- Keep exactly **one** refresh token, in memory only (no `localStorage`/`sessionStorage`), and **serialize** renewals (one in flight; other callers wait for it). Two tabs renewing with the same token look like a replay.
- Presenting an already-used (rotated-out) token is treated as theft: IAM revokes the **whole chain** (the current refresh token and the access token with it) and logs `WARNING sso.refresh_token.reuse_detected`. The user must sign in again.
- Do not retry a failed renewal with the same token after a network error you cannot classify when the request may have reached IAM; sign in again instead (the new token may exist already and the old one is spent).

## Errors (`400`, JSON `{"error": "...", "error_description": "..."}`; RFC 6749 §5.2)
| error | when | do |
| --- | --- | --- |
| `invalid_grant` | refresh token unknown, expired, revoked, already used, or the chain was revoked (sign-out, reuse, `revokeAllForIdentity`, MFA reset) | drop the tokens, start sign-in again |
| `invalid_client` | wrong or unknown `client_id` | configuration error |
| `invalid_request` | a missing parameter | fix the request |
| `429` + `Retry-After` | per-address token rate limit | wait; not a sign-out |
| `503 {"error":"temporarily_unavailable"}` | no usable signing key | retry later, keep the token |

## Lifetimes (confirmed by user decision 2026-12-05 (stack/ADR-103); configuration, not code)
- Access token: 10 minutes.
- Refresh token: **idle limit 8 hours** (each token is valid 8 hours from its issue; using it issues a fresh one) and **absolute limit 7 days** after sign-in (a token issued near the end expires at that moment). After either, sign in again.
- Values: `IAM_BROWSER_REFRESH_IDLE_TIMEOUT=PT8H`, `IAM_BROWSER_REFRESH_ABSOLUTE_LIFETIME=P7D`.

## Sign-out
Revoke first, then end the session:
1. `POST {issuer}/oauth2/revoke` with `token=<refresh token>&token_type_hint=refresh_token&client_id=market-web` (no secret; `200` also when the token is already dead). This ends the chain and the access token of the same authorization.
2. Optionally `GET {issuer}/connect/logout?id_token_hint=...&client_id=market-web&post_logout_redirect_uri=...` when a post-logout URI is registered (ADR-004 defers it for `market-web`; revoking is enough for the app).
Either way the already-issued access token stays valid at a downstream service for up to its own 10 minutes (store-api checks the signature and expiry only).

## For the market app
Behind `VITE_IAM_SIGN_IN`: renew about 1 minute before `exp` (or on a `401` from store-api, once, then sign in again). The buyer web renewal needs no `offline_access`, no secret, and no new IAM route.
