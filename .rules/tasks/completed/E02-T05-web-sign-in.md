# E02-T05 Web Google Sign-In (J8 Web)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D7; [ADR-003](../../adr/003-backend-storefront-contracts.md) D4; [ADR-004](../../adr/004-web-sign-in-session.md) D1–D8 (approved 2026-11-23); [SAD](../../specs/02-1_SAD_Storefront.md) §4 J8, §5.1, §12
- **Backend Contracts:** Backend OIDC sign-in with self-registration ([backend ADR-049](../../backend-api/adr/049-buyer-self-registration-zalo-mini-app-sign-in.md) D1, E02-T24 built); `POST /me/customer` (D5, E06-T13 built, approved 2026-11-23); [IAM SAD §16](../../backend-api/specs/02-1_SAD_IAM_Management.md)
- **Prerequisites:** E02-T13 (approved 2026-11-23, `b73ed07`); may run alongside E02-T01..T04
- **Status:** approved (2026-11-24)

## Objective
`buyer-web` sign-in through the backend's OIDC issuer (ADR-004 D1, D2): a header entry, and one app function that checkout (E02-T06) will call with its return path; the redirect callback at `/auth/callback`; `POST /auth/login` with only `AUTHENTICATED` handled and the other outcomes explained (D3); session in memory only (`useSessionStore`), with no device token kept and the PKCE state in `sessionStorage` for the round trip only (D4); `POST /me/customer` once, keeping `customerId` in memory (D6); sign-out and session expiry (`expireSession`, D5). Excludes the Mini App (E02-T09) and the guest cart claim, which moved to E02-T04 (ADR-004 D7).

## Acceptance Criteria
- [x] No token in storage, the URL after the redirect, or logs, and no PKCE state left in `sessionStorage` after the callback (tests inspect storage, the URL, and the console)
- [x] Without `VITE_OIDC_ISSUER` and `VITE_OIDC_CLIENT_ID`, the storefront works and the sign-in entry explains that sign-in is unavailable
- [x] A 401 for the current token expires the session and returns to a signed-out state without losing the guest cart
- [x] `DEVICE_VERIFICATION_PENDING`, `MFA_PENDING`, a `401`, and a failed `POST /me/customer` each show an explanation (and a retry where it can help); recorded in SAD §4 J8
- [x] axe clean; 360 px
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [x] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [x] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-23 (Session 1)
- **Verified:**
  - Activated by the user (E02-T05 selected 2026-11-23).
  - Prerequisite: E02-T13 approved 2026-11-23 (`b73ed07`). The E02-T03 close-out is uncommitted and goes into this task's first commit.
  - Backend, read 2026-11-23 (docs, and backend source read-only):
    - `POST /auth/login` `{idToken, deviceToken?, deviceLabel?}` → `LoginResponse {state, authIdentityId, provider, challengeToken, sessionToken, sessionExpiresAt, deviceToken, phoneVerificationRequired}` (IAM SAD §9, §13; `iam/dto/LoginResponse.java`, `IamAuthenticationService.deviceAwareLogin`). Built.
      - No verified phone (a new Google buyer): `AUTHENTICATED`, `phoneVerificationRequired: true`, no `sessionToken`. The OIDC ID token itself is the bearer. An unknown device is registered and its `deviceToken` returned.
      - Verified phone on a trusted device: `AUTHENTICATED` with an IAM `sessionToken` (the raw ID token is then refused).
      - Verified phone on a new device: `DEVICE_VERIFICATION_PENDING` (OTP at `/auth/device-verification`). TOTP enabled: `MFA_PENDING` (`/auth/mfa`).
    - Self-registration: backend E02-T24, built (approved 2026-11-23), behind `iam.self-registration.enabled`.
    - `POST /me/customer`: backend E06-T13, built (approved 2026-11-23).
    - Guest cart claim `POST /carts/{cartId}/claim` needs the guest token and the customer (Cart SAD; backend E07-T05, built). Our cart store keeps no guest token yet; carts come with E02-T04.
    - Issuer: one generic OIDC issuer (`IAM_OIDC_ISSUER_URI`, audience `IAM_OIDC_AUDIENCE`); Google is configured at that provider (backend ADR-047 D16). The client must use a maintained OIDC client library (IAM SAD §9). Issuer URL and client ID are per-environment public values from the backend team.
  - Workspace: `main` at `0261e1d`, plus the uncommitted E02-T03 close-out.
- **References Consulted:** ADR-001 D7; ADR-003 D4; SAD §4 J8, §5.1, §12; backend ADR-047 D16, ADR-049 D1, D5; IAM SAD §9, §13, §16; Cart SAD (claim); backend `LoginRequest`, `LoginResponse`, `AuthenticationState`, `IamAuthenticationService`.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Blockers/Decisions:** a new library (OIDC client) and session handling need an ADR (RULES §10). Four decisions go to the user with the startup statement: supported login states, the device token, where the redirect's PKCE state lives, and where the guest cart claim belongs.
- **Next:** startup statement, then wait for approval before editing.


### 2026-11-23 (Session 1, startup)
- **Blockers/Decisions:** the user answered the four activation questions (2026-11-23):
  - login states: sign-in only; `DEVICE_VERIFICATION_PENDING` and `MFA_PENDING` are explained, not handled;
  - device token: not stored;
  - redirect: full-page redirect, with the PKCE state in `sessionStorage` for the round trip only;
  - guest cart claim: moves to E02-T04.
  - These are written down as [ADR-004](../../adr/004-web-sign-in-session.md) (PROPOSED), with `oidc-client-ts` 3.5.0 (Apache-2.0, published 2026-03-13).
- **Next:** user review of ADR-004. After approval: rescope this brief and the epic lines (claim to E02-T04), then implement.

### 2026-11-23 (Session 1, ADR approved)
- **Blockers/Decisions:** the user approved ADR-004 ("approved", 2026-11-23). Brief rescoped: the guest cart claim moved to E02-T04 (D7); acceptance criteria follow D2–D4.
- **Next:** implement: `shared-logic` sign-in completion (`/auth/login`, `/me/customer`) and session store; `buyer-web` OIDC binding, callback route, header entry.

### 2026-11-24 (Session 1, implementation)
- **Hypothesis:** with the real `oidc-client-ts`, a sign-in from a page is one authorize redirect (PKCE S256, public client) and one token exchange. Then come one `POST /auth/login` with only the ID token, and one `POST /me/customer` with the bearer, and the buyer lands back on the starting path. No token, code, device token or challenge is ever written to storage, the URL or the console. Only `AUTHENTICATED` starts a session. Discriminating checks: the tests below and the mutations.
- **Verified** (Node 22.22.2, from the repository root):
  - `yarn lint`: clean.
  - `yarn test`: 31 files, 285 tests passed (265 before). New:
    - `shared-logic/src/auth/sign-in.test.js`:
      - a buyer without a phone: the ID token is the bearer, then `/me/customer`, and the device token and email are not kept;
      - the backend `sessionToken` wins when present;
      - `DEVICE_VERIFICATION_PENDING`, `MFA_PENDING` and an unknown state start no session and send no `/me/customer`;
      - `401` → refused; offline → `failed` with kind `network`;
      - `/me/customer` failing keeps the session, and the retry completes it; a `401` there expires the session;
      - `setCustomerId` only while signed in;
      - `safeReturnPath`/`signInPath` refuse `//host`, `/\`, absolute URLs, sign-in routes, whitespace, control characters and over-long paths;
      - `resolveSignInConfig` (https, or `http://localhost` only; no query; client ID without spaces).
    - `buyer-web/src/pages/SignIn.test.jsx` (fake binding):
      - the header link carries the current path, the button starts with it, and a foreign `returnTo` becomes `/`;
      - the unavailable environment is explained;
      - the callback returns to the stall, with a single `complete` call (StrictMode-safe), the bearer on `/me/customer`, then "Tài khoản" and sign-out;
      - nothing in the DOM, `localStorage`, `sessionStorage` or console;
      - device check and TOTP explained, with no `/me/customer` and the challenge not rendered; refused account; cancelled redirect; customer retry;
      - session expiry shows the notice, keeps the guest cart ID, and the "Đăng nhập lại" link and close work;
      - `takeCallbackUrl` replaces the address on the callback only;
      - axe.
  - `yarn check:deps`: "Dependency direction OK."
  - `yarn build`: both apps built.
    - buyer-web `index` chunk 14.63 kB (9.34 kB before); `oidc-client-ts` is its own 67.5 kB (17.1 kB gzip) chunk, loaded only when sign-in starts, completes, or has leftover state to clear.
    - No `oidc-client-ts` in the Mini App build.
    - No mock IDs, `e2e.test` or `pk_e2e` in `dist` or `www`.
  - `yarn test:e2e`:
    - buyer-web 34 passed (30 before). New `e2e/sign-in.spec.js` with the real library and a stand-in issuer (`e2e/oidc-issuer.js`), which checks the PKCE verifier against the S256 challenge and refuses a client secret, on phone-360 and desktop:
      - stall → "Đăng nhập" → `/sign-in?returnTo=…` (360 px, axe) → issuer → back on the stall, signed in;
      - authorize had `response_type=code`, S256, `openid email`, `/auth/callback`;
      - API calls were `/auth/login` without a bearer and with body `{idToken}` only, then `/me/customer` with `Bearer <idToken>`;
      - storage holds only the cluster; `sessionStorage` is empty after the callback; every storage write during the flow was recorded, and only `mnd-market.oidc.*` request state was written;
      - no ID token, subject, device token, code or email in storage, the writes, the URL or the console;
      - a reload signs out;
      - the device-check outcome is explained at `/auth/callback`, with no session, 360 px and axe.
    - buyer-zalo-app 12 passed (unchanged).
  - Screenshots looked at (360 px):
    - the sign-in page;
    - the signed-in stall. Signed out and signed in looked the same at 360 px, so the signed-in entry now uses the filled `account-circle` icon, added to the MDI subset.
  - Mutations, each caught and then reverted:
    - `sessionToken` ignored (2 unit failures);
    - `MFA_PENDING` treated as signed in (2);
    - `code`/`state` left in the address bar (1);
    - the library's user kept in `sessionStorage`: at first not caught, because `removeUser()` deletes it at once. The browser check now records every storage write, and the mutation fails both e2e runs.
  - `git diff --check`: clean.
  - Not run: a real OIDC provider and the real backend (they need the environment's issuer, client ID and self-registration flag; E02-T08).
- **References Consulted:**
  - ADR-004; IAM SAD §9, §13, §16;
  - backend source, read-only: `LoginRequest`, `LoginResponse`, `AuthenticationState`, `IamAuthenticationService.deviceAwareLogin`, `MyCustomerController`, `CustomerProfileResponse`, `IamBearerAuthenticationFilter`, `IamSecurityService.authenticateBearer`;
  - `oidc-client-ts` 3.5.0 type definitions and response validator.
- **Changes:**
  - `packages/shared-logic`:
    - new `src/auth/sign-in.js` with its test;
    - `stores/session-store.js` (`customerId`, `setCustomerId`);
    - `config/storefront-config.js` (`resolveSignInConfig`); `index.js`.
  - `packages/styles`: `icons.scss` (`account-circle`).
  - `apps/buyer-web`:
    - `oidc-client-ts` 3.5.0 (`package.json`, `yarn.lock`);
    - new `src/platform/oidc.js`, `src/app/sign-in.js`, `src/pages/SignInPage.jsx`, `src/pages/AuthCallbackPage.jsx`, `src/pages/SignIn.test.jsx`;
    - `App.jsx`, `AppLayout.jsx` (account entry, expired notice), `routes.jsx`, `main.jsx`, `_layout.scss`;
    - `playwright.config.js` (placeholder issuer for the storefront build); new `e2e/oidc-issuer.js`, `e2e/sign-in.spec.js`.
  - `local.env.example` (`VITE_OIDC_ISSUER`, `VITE_OIDC_CLIENT_ID`).
  - Records:
    - SAD §4 (routes, J8), §5.1, §5.4 (sign-in), §9 (rows), §12 (the storage exception);
    - ADR-004 status; `INDEX.md` (ADR-003 D4, ADR-004 implementation status);
    - Epic 02 lines; the E02-T04 brief (the claim).
- **Blockers/Decisions:**
  - Local choices:
    - sign-in is a page (`/sign-in`), so the header and checkout share one place that also explains an unavailable environment;
    - signing out is local only (ADR-004 D5);
    - the library is loaded on demand (FCP budget, ADR-001 D14).
  - **Conflict found with the backend contract (outside this task's slice; it needs a decision):**
    - The built backend reads API keys only from `Authorization: Bearer pk_…` (`IamBearerAuthenticationFilter` reads only `Authorization`; `IamSecurityService.authenticateBearer` treats a `pk_`/`sk_` value as a key). Nothing in its main code reads `X-API-Key`.
    - Our API client sends the storefront key as `X-API-Key` (ADR-003 D2, SAD §9.1), as backend `adr/QUICK-REFERENCE.md` documents. So today our anonymous requests reach the backend with no credential. The built `GET /categories` (E02-T02) would get `401`, and the home falls back to "Tất cả".
    - Signed-in requests are unaffected: the user bearer goes in `Authorization`, and `/auth/login` is public.
    - The proposal (RULES §9 rule 5) goes to the user at review.
- **Next:** user review, and a decision on the API-key header conflict.

### 2026-11-24 (Session 1, close)
- **Approved:** by the user on 2026-11-24 ("Approved"). Commit `2e84b99`.
- **Open after close:**
  - A real sign-in needs the environment's `VITE_OIDC_ISSUER` and `VITE_OIDC_CLIENT_ID`, the redirect URI registered at the provider, and `iam.self-registration.enabled` at the backend (ADR-004 consequences); checked at E02-T08.
  - The API-key header conflict goes to the backend as R9 (`MARKET-REQ-2026-11-24-storefront-key-header.md`), per the user's approval of the recommendation.
  - E02-T04 claims the guest carts when `customerId` appears (ADR-004 D7); E02-T06 sends buyers to `signInPath()` on `403 signInRequired`; E02-T09 reuses `completeSignIn` in the Mini App.
- **Next:** none; the user selects the next task.
