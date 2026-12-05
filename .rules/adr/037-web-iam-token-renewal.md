# ADR-037: Buyer Web Renews the IAM Access Token

**Status:** APPROVED (autopilot, 2026-12-05, run 40). The decision is the user's (`/contracts/market-notes/DECISION-2026-12-05-pending-batch-answers.md`, item 11 (a)); the contract is the IAM note `IAM-NOTE-2026-12-05-market-web-refresh-token.md` (both copied to `.rules/input/`). Amends ADR-036 (out-of-scope line "web silent renewal") and ADR-004 D4 (token kept in memory) only for the IAM path.

| # | Decision | Detail |
|---|---|---|
| D1 | **Scope** | Only with `VITE_IAM_SIGN_IN=true` on buyer-web. Switch OFF: no renewer is created and nothing changes (the 401 hook still expires the session). |
| D2 | **Storage** | The refresh token lives in a closure in `packages/shared-logic/src/auth/iam-web-renewal.js`: memory only. Never `localStorage`, `sessionStorage`, a cookie, a URL or a log (the IAM note forbids web storage; a reload starts anonymous, like the access token). No reason to store it exists, so no exception is recorded. |
| D3 | **Request** | `POST <issuer>/oauth2/token`, `grant_type=refresh_token&client_id=market-web&refresh_token=…`; no secret, no `Authorization`, no `scope`, no `code_verifier`. `offline_access` is NOT requested (the IAM note refuses it); `scope` stays `openid email`. |
| D4 | **Rotation** | Every success returns a new refresh token; it replaces the old one at once. Exactly one token is held. |
| D5 | **Single flight** | One renewal in flight; the timer, the 401 path and any other caller share its promise. |
| D6 | **When** | About 60 s before the access token's `exp` (floor 5 s), and on the first 401 of a request: the API client (`renewAccessToken` option) renews and retries that request once; if no token comes back the session expires as before. |
| D7 | **Errors** | `invalid_grant`: end the session. A network failure (the token may be spent): end the session, never retry with the same token. `429`/`503`: keep the session and token, try again in 30 s. A malformed success answer: end the session. |
| D8 | **Sign-out** | An explicit sign-out revokes the refresh token at `<issuer>/oauth2/revoke` (best effort), then forgets it. No `/connect/logout` (no post-logout URI registered for `market-web`). |

**Lifetimes** (IAM configuration, confirmed by user decision 2026-12-05 (stack/ADR-103)): access token 10 minutes; refresh token idle limit 8 hours, absolute limit 7 days.

**Authorizes:** E14-T04 (renewal), E14-T05 (image build arguments). **Backend contracts:** the IAM note above; no MARKET-REQ. IAM must list the market origin in `IAM_CORS_ALLOWED_ORIGINS` (browser calls the token and revoke routes).
